// Where data lives. Every record carries id, updatedAt, by and space, and deletes are kept as markers,
// so a sync service can be added here later without changing the rest of the app.
const Store = (() => {
  const recs = new Map(), DB = 'monetmore'; let db = null, err = null;
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('records', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  async function init(memoryOnly) {
    if (memoryOnly) return;
    db = await open();
    db.onversionchange = () => db.close();
    const all = await new Promise((ok, no) => { const q = db.transaction('records').objectStore('records').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    all.forEach(r => recs.set(r.id, r));
    navigator.storage?.persist?.().catch(() => { });
  }
  function write(list) {
    list.forEach(r => recs.set(r.id, r));
    if (!db) return Promise.resolve();
    return new Promise((ok, no) => {
      const t = db.transaction('records', 'readwrite'), s = t.objectStore('records');
      list.forEach(r => s.put(r)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
    }).catch(e => { err = e; Store.onerror?.(e); });
  }
  const stamp = r => ({ space: 'personal', by: 'me', createdAt: Date.now(), ...r, id: r.id || newId(), updatedAt: Date.now() });
  return {
    init, newId, has: id => recs.has(id), get: id => recs.get(id),
    list: type => [...recs.values()].filter(r => r.type === type && !r.deleted),
    all: () => [...recs.values()],
    put: (...rs) => { const l = rs.map(stamp); write(l); return l[0]; },
    putMany: rs => write(rs.map(stamp)),
    putRaw: rs => write(rs),
    remove: id => { const r = recs.get(id); if (r) write([stamp({ ...r, deleted: true })]); },
    async wipe() { recs.clear(); if (db) await new Promise(ok => { const t = db.transaction('records', 'readwrite'); t.objectStore('records').clear(); t.oncomplete = ok; }); }
  };
})();
