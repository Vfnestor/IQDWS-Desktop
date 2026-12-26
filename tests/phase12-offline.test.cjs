'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createQueueStore } = require('../src/offline/queue-store.cjs');
const { createSyncEngine } = require('../src/offline/sync-engine.cjs');

// Stand-in for Electron safeStorage (DPAPI), which only exists inside Electron.
const key = crypto.randomBytes(32);
const encrypt = text => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const data = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]); };
const decrypt = bytes => { const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)); d.setAuthTag(bytes.subarray(12, 28)); return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString('utf8'); };
const SITE = 'a'.repeat(24);
const input = title => ({ siteId: SITE, organizationId: SITE, title, description: 'x', category: 'process', severity: 'low' });
const ok = { status: 201, data: { defect: { _id: 'd' } } };
const offline = () => { throw Error('ECONNRESET'); };

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'iqdws-'));
  const ctx = { dir, owner: 'u1', ready: true, sent: [], send: async () => ok, lookup: async () => ({ status: 200, data: { status: 'not_found' } }) };
  ctx.store = createQueueStore({ dir, encrypt, decrypt });
  ctx.transport = { ready: async () => ctx.ready, send: async (who, item) => { ctx.sent.push([who, item.body.title, item.id]); return ctx.send(item); }, lookup: async () => ctx.lookup() };
  ctx.engine = createSyncEngine({ store: ctx.store, transport: ctx.transport, getOwner: () => ctx.owner });
  return ctx;
}

test('queue is encrypted, survives restart and syncs in order', async () => {
  const c = await setup(); c.ready = false;
  assert.equal((await c.engine.submit('defect.create', input('first-secret'))).code, 'QUEUED_OFFLINE');
  await c.engine.submit('defect.create', input('second'));
  assert.equal((await fs.readFile(c.store.fileFor('u1'))).includes('first-secret'), false);
  c.ready = true;
  const restarted = createSyncEngine({ store: createQueueStore({ dir: c.dir, encrypt, decrypt }), transport: c.transport, getOwner: () => 'u1' });
  await restarted.flush();
  assert.deepEqual(c.sent.map(s => s[1]), ['first-secret', 'second']);
  assert.equal((await restarted.status()).pending, 0);
});
test('duplicate submissions are queued once', async () => {
  const c = await setup(); c.ready = false;
  await Promise.all([c.engine.submit('defect.create', input('a')), c.engine.submit('defect.create', input('a'))]);
  assert.equal((await c.engine.status()).items.length, 1);
});
test('lost response is reconciled without resending', async () => {
  const c = await setup(); c.send = offline;
  assert.equal((await c.engine.submit('defect.create', input('a'))).code, 'SYNC_RESULT_UNKNOWN');
  c.lookup = async () => ({ status: 200, data: { status: 'succeeded', response: {} } });
  await c.engine.flush();
  assert.equal(c.sent.length, 1);
  assert.equal((await c.engine.status()).items[0].state, 'succeeded');
});
test('not_found resends with the same key; an old server never causes a resend', async () => {
  const c = await setup(); c.send = offline;
  await c.engine.submit('defect.create', input('a'));
  c.lookup = async () => ({ status: 404, data: { error: { code: 'NOT_FOUND' } } });
  await c.engine.flush(); assert.equal(c.sent.length, 1);
  c.lookup = async () => ({ status: 200, data: { status: 'not_found' } }); c.send = async () => ok;
  await c.engine.flush();
  assert.equal(c.sent.length, 2); assert.equal(c.sent[0][2], c.sent[1][2]);
});
test('unknown outcome needs review and cannot be discarded; captive portal is not success', async () => {
  const c = await setup(); c.send = async () => ({ status: 200, data: {} });
  await c.engine.submit('defect.create', input('a'));
  c.lookup = async () => ({ status: 200, data: { status: 'unknown' } });
  await c.engine.flush();
  const [item] = (await c.engine.status()).items;
  assert.equal(item.state, 'needs_review');
  assert.equal((await c.engine.discard(item.id)).ok, false);
});
test('users are isolated and an expired session sends nothing', async () => {
  const c = await setup(); c.ready = false;
  await c.engine.submit('defect.create', input('mine'));
  c.owner = 'u2'; c.ready = true;
  await c.engine.flush();
  assert.equal(c.sent.length, 0); assert.equal((await c.engine.status()).items.length, 0);
  c.owner = null;
  await assert.rejects(c.engine.submit('defect.create', input('x')), /SESSION_EXPIRED/);
  c.owner = 'u1'; c.ready = false; await c.engine.flush(); assert.equal(c.sent.length, 0);
});
test('deterministic failure is reported and can be retried', async () => {
  const c = await setup(); c.send = async () => ({ status: 403, data: { error: { code: 'FORBIDDEN' } } });
  assert.equal((await c.engine.submit('defect.create', input('a'))).code, 'FORBIDDEN');
  c.send = async () => ok;
  const [item] = (await c.engine.status()).items;
  await c.engine.retry(item.id);
  assert.equal((await c.engine.status()).items[0].state, 'succeeded');
});
test('corrupt file falls back to backup, then is quarantined rather than deleted', async () => {
  const c = await setup(); c.ready = false;
  await c.engine.submit('defect.create', input('a'));
  await c.engine.submit('defect.create', input('b'));
  const file = c.store.fileFor('u1');
  await fs.writeFile(file, 'garbage');
  let state = await c.store.read('u1');
  assert.equal(state.warning, 'QUEUE_RECOVERED_FROM_BACKUP'); assert.ok(state.items.length >= 1);
  await fs.writeFile(file, 'garbage'); await fs.writeFile(`${file}.bak`, 'garbage');
  state = await c.store.read('u1');
  assert.equal(state.warning, 'QUEUE_CORRUPTED');
  assert.ok((await fs.readdir(c.dir)).some(n => n.includes('.corrupt-')));
});
test('payload limit and operation allowlist are enforced', async () => {
  const c = await setup();
  await assert.rejects(c.engine.submit('users.delete', input('a')), /OPERATION_NOT_ALLOWED/);
  await assert.rejects(c.engine.submit('defect.create', { ...input('a'), description: 'x'.repeat(20000) }), /OPERATION_TOO_LARGE/);
});
