'use strict';
const crypto = require('node:crypto');
const { TYPES, buildOperation } = require('./operations.cjs');

const MAX_OPEN = 200;
const KEEP_SUCCEEDED = 30;
const UNFINISHED = ['pending', 'sending', 'ambiguous', 'needs_review'];
function fail(code) { return Object.assign(new Error(code), { code }); }

/**
 * transport.ready(owner)        -> true when a usable access token exists for this owner
 * transport.send(owner, item)   -> { status, data }; throws when no response arrived
 * transport.lookup(owner, key)  -> { status, data }
 */
function createSyncEngine({ store, transport, getOwner, now = () => new Date().toISOString(), uuid = () => crypto.randomUUID() }) {
  let chain = Promise.resolve();
  let online = null;
  const owner = () => { const value = getOwner(); if (!value) throw fail('SESSION_EXPIRED'); return value; };
  const patch = (who, id, changes) => store.update(who, state => {
    const item = state.items.find(entry => entry.id === id);
    if (item) Object.assign(item, changes, { updatedAt: now() });
    if (changes.state === 'succeeded') {
      state.lastSyncAt = now();
      if (item) item.body = null;
      const done = state.items.filter(entry => entry.state === 'succeeded');
      const drop = new Set(done.slice(0, Math.max(0, done.length - KEEP_SUCCEEDED)).map(entry => entry.id));
      state.items = state.items.filter(entry => !drop.has(entry.id));
    }
  });

  // Returns false when the queue must stop (to preserve order or for lack of connectivity).
  async function reconcile(who, item) {
    let reply;
    try { reply = await transport.lookup(who, item.id); } catch { online = false; return false; }
    online = true;
    const status = reply.status === 200 ? reply.data?.status : null;
    if (status === 'not_found') await patch(who, item.id, { state: 'pending', error: null });
    else if (status === 'succeeded') await patch(who, item.id, { state: 'succeeded', error: null, result: reply.data.response || null });
    else if (status === 'failed') await patch(who, item.id, { state: 'failed', error: reply.data.errorCode || 'REQUEST_FAILED' });
    else if (status === 'unknown') await patch(who, item.id, { state: 'needs_review', error: 'IDEMPOTENCY_OUTCOME_UNKNOWN' });
    else return false; // still processing, or the server cannot answer: never resend blindly
    return true;
  }

  async function send(who, item) {
    if (!await transport.ready(who) || getOwner() !== who) return false;
    await patch(who, item.id, { state: 'sending', attempts: item.attempts + 1 });
    let reply;
    try { reply = await transport.send(who, item); }
    catch (error) {
      online = false;
      // NOT_SENT is raised only when the request provably never left this machine.
      await patch(who, item.id, error.code === 'NOT_SENT'
        ? { state: 'pending', attempts: item.attempts, error: null }
        : { state: 'ambiguous', error: 'NETWORK_RESULT_UNKNOWN' });
      return false;
    }
    online = true;
    const { status, data } = reply;
    const code = data?.error?.code;
    if (status >= 200 && status < 300 && data?.[TYPES[item.type].result]) {
      await patch(who, item.id, { state: 'succeeded', error: null, result: data });
      return true;
    }
    if (code === 'IDEMPOTENCY_OUTCOME_UNKNOWN') { await patch(who, item.id, { state: 'needs_review', error: code }); return true; }
    if (status === 401 || status === 429 || code === 'IDEMPOTENCY_STORE_UNAVAILABLE') {
      await patch(who, item.id, { state: 'pending', error: code || `HTTP_${status}` });
      return false;
    }
    // Only an explicit API error below 500 proves that nothing was written.
    if (code && status >= 400 && status < 500 && code !== 'IDEMPOTENCY_IN_PROGRESS') {
      await patch(who, item.id, { state: 'failed', error: code });
      return true;
    }
    await patch(who, item.id, { state: 'ambiguous', error: code || 'UNEXPECTED_RESPONSE' });
    return false;
  }

  async function run() {
    const who = getOwner();
    if (!who) return;
    const blocked = new Set();
    const ids = (await store.read(who)).items.map(item => item.id);
    for (const id of ids) {
      if (getOwner() !== who) return;
      let item = (await store.read(who)).items.find(entry => entry.id === id);
      if (!item || item.state === 'succeeded') continue;
      // A "sending" item seen here was interrupted by a crash.
      if (['sending', 'ambiguous', 'needs_review'].includes(item.state)) {
        if (!await transport.ready(who)) return;
        if (!await reconcile(who, item)) return;
        item = (await store.read(who)).items.find(entry => entry.id === id);
        if (!item || item.state === 'succeeded') continue;
      }
      const entity = item.entity || item.id;
      if (item.state === 'pending' && !blocked.has(entity) && !await send(who, item)) return;
      const after = (await store.read(who)).items.find(entry => entry.id === id);
      if (after && after.state !== 'succeeded') blocked.add(entity);
    }
  }
  function flush() { chain = chain.then(run, run); return chain; }

  async function submit(type, input, targetId) {
    const who = owner();
    const operation = buildOperation(type, input, targetId);
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify([type, operation.entity, operation.body])).digest('hex');
    const id = await store.update(who, state => {
      const same = state.items.find(item => item.fingerprint === fingerprint && UNFINISHED.includes(item.state));
      if (same) return same.id;
      if (state.items.filter(item => item.state !== 'succeeded').length >= MAX_OPEN) throw fail('OFFLINE_QUEUE_FULL');
      const item = { id: uuid(), ...operation, fingerprint, state: 'pending', attempts: 0, error: null, result: null, createdAt: now(), updatedAt: now() };
      state.items.push(item);
      return item.id;
    });
    // Persisted before anything is sent; a sync failure must not lose or misreport it.
    await flush().catch(() => {});
    const item = (await store.read(who)).items.find(entry => entry.id === id);
    if (item.state === 'succeeded') return { ok: true, data: item.result };
    if (item.state === 'failed') return { ok: false, code: item.error };
    return { ok: false, queued: true, code: item.state === 'pending' ? 'QUEUED_OFFLINE' : 'SYNC_RESULT_UNKNOWN' };
  }

  async function status() {
    const state = await store.read(owner());
    return {
      ok: true, online, lastSyncAt: state.lastSyncAt, warning: state.warning || null,
      pending: state.items.filter(item => UNFINISHED.includes(item.state)).length,
      failed: state.items.filter(item => item.state === 'failed').length,
      items: state.items.map(({ id, type, label, summary, state: itemState, error, attempts, createdAt }) =>
        ({ id, type, label, summary, state: itemState, error, attempts, createdAt }))
    };
  }

  async function change(id, allowed, apply) {
    const who = owner();
    const done = await store.update(who, state => {
      const item = state.items.find(entry => entry.id === id);
      if (!item || !allowed(item)) return false;
      apply(state, item);
      return true;
    });
    return done ? { ok: true } : { ok: false, code: 'OPERATION_STATE_CONFLICT' };
  }
  return {
    submit, status, flush,
    sync: async () => { owner(); await flush(); return status(); },
    retry: async id => {
      const result = await change(id, item => item.state === 'failed', (_state, item) => Object.assign(item, { state: 'pending', error: null }));
      if (result.ok) await flush();
      return result;
    },
    // Anything that may have reached the server can never be discarded here.
    discard: id => change(id, item => item.state === 'failed' || (item.state === 'pending' && item.attempts === 0),
      (state, item) => { state.items = state.items.filter(entry => entry !== item); }),
    setOnline: value => { online = value; }
  };
}
module.exports = { createSyncEngine };
