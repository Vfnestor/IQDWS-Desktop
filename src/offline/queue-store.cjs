'use strict';
const nodeFs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const empty = () => ({ version: 1, items: [], lastSyncAt: null });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function fail(code) { return Object.assign(new Error(code), { code }); }

// Encrypted, atomic, per-owner queue file. All access to one owner is serialized.
function createQueueStore({ dir, encrypt, decrypt, fs = nodeFs }) {
  const chains = new Map();
  const fileFor = owner => path.join(dir, `queue-${crypto.createHash('sha256').update(owner).digest('hex')}.bin`);

  async function rename(from, to) {
    for (let attempt = 0; ; attempt += 1) {
      try { return await fs.rename(from, to); }
      catch (error) {
        // Windows antivirus and indexers can hold the target for a moment.
        if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        await wait(20 * 2 ** attempt);
      }
    }
  }
  async function atomicWrite(file, bytes) {
    const temp = `${file}.${process.pid}.tmp`;
    const handle = await fs.open(temp, 'w', 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await rename(temp, file);
  }
  async function readOne(file) {
    let bytes;
    try { bytes = await fs.readFile(file); }
    catch (error) { if (error.code === 'ENOENT') return { missing: true }; throw error; }
    try {
      if (bytes.length > MAX_FILE_BYTES) throw fail('QUEUE_TOO_LARGE');
      const state = JSON.parse(decrypt(bytes));
      if (state?.version !== 1 || !Array.isArray(state.items)) throw fail('QUEUE_INVALID');
      return { state, bytes };
    } catch (error) {
      if (error.code === 'OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE') throw error;
      return { corrupt: true };
    }
  }
  // Damaged files are set aside, never deleted.
  const quarantine = file => rename(file, `${file}.corrupt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`);

  async function load(owner) {
    const file = fileFor(owner);
    const main = await readOne(file);
    if (main.state) return main;
    if (main.corrupt) await quarantine(file);
    const backup = await readOne(`${file}.bak`);
    if (backup.state) {
      backup.state.warning = 'QUEUE_RECOVERED_FROM_BACKUP';
      await atomicWrite(file, Buffer.from(encrypt(JSON.stringify(backup.state))));
      return { state: backup.state };
    }
    if (backup.corrupt) await quarantine(`${file}.bak`);
    const state = empty();
    if (main.corrupt || backup.corrupt) {
      state.warning = 'QUEUE_CORRUPTED';
      await atomicWrite(file, Buffer.from(encrypt(JSON.stringify(state))));
    }
    return { state };
  }

  function serialize(owner, task) {
    const next = (chains.get(owner) || Promise.resolve()).then(task, task);
    chains.set(owner, next.catch(() => {}));
    return next;
  }
  return {
    fileFor,
    read: owner => serialize(owner, async () => (await load(owner)).state),
    update: (owner, change) => serialize(owner, async () => {
      const { state, bytes } = await load(owner);
      const result = change(state);
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      const file = fileFor(owner);
      if (bytes) await atomicWrite(`${file}.bak`, bytes);
      await atomicWrite(file, Buffer.from(encrypt(JSON.stringify(state))));
      return result;
    })
  };
}
module.exports = { createQueueStore };
