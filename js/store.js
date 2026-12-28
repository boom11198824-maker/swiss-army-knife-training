// IndexedDB 저장소. 메모리의 state를 고친 뒤 save*로 기록한다.
import { defaultCycle, defaultSettings } from './data.js';
import { ensureProgram, newProgram } from './plans.js';
import { makeBackup, sorted } from './logic.js';

const DB = 'swiss-army-knife';
const KEYS = ['program', 'cycle', 'settings', 'active'];
export const state = { program: null, cycle: null, settings: null, active: null, sessions: [], body: [] };

let db;
let onError = () => {};
export const onSaveError = (fn) => { onError = fn; };

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('sessions', { keyPath: 'id' });
      r.result.createObjectStore('body', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
/** 여러 변경을 한 트랜잭션으로 저장한다. 전부 저장되거나 전부 취소된다. */
function tx(fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(['kv', 'sessions', 'body'], 'readwrite', { durability: 'strict' });
    t.oncomplete = () => res();
    t.onerror = t.onabort = () => { onError(t.error); rej(t.error); };
    fn({ kv: t.objectStore('kv'), sessions: t.objectStore('sessions'), body: t.objectStore('body') });
  });
}
const get = (store, method, arg) => new Promise((res, rej) => {
  const r = db.transaction(store).objectStore(store)[method](arg);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

export async function load() {
  db = await open();
  const [program, cycle, settings, active] = await Promise.all(KEYS.map((k) => get('kv', 'get', k)));
  state.program = program ? ensureProgram(program) : newProgram();
  state.cycle = cycle || defaultCycle();
  state.settings = { ...defaultSettings(), ...settings };
  state.active = active || null;
  state.sessions = sorted(await get('sessions', 'getAll'));
  state.body = sortBody(await get('body', 'getAll'));
  navigator.storage?.persist?.().catch(() => {});
}
const sortBody = (l) => l.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));

export const saveKey = (...keys) => tx(({ kv }) => keys.forEach((k) => kv.put(state[k], k))).catch(() => {});
export const saveActive = () => saveKey('active');

/** 운동 기록 저장. extra로 순환·진행 중 운동 변경을 같은 트랜잭션에 묶는다. */
export async function saveSession(rec, extra = {}) {
  await tx((s) => { s.sessions.put(rec); for (const [k, v] of Object.entries(extra)) s.kv.put(v, k); });
  state.sessions = sorted([...state.sessions.filter((x) => x.id !== rec.id), rec]);
  Object.assign(state, extra);
}
export async function deleteSession(id) {
  await tx((s) => s.sessions.delete(id));
  state.sessions = state.sessions.filter((x) => x.id !== id);
}
export async function saveBody(rec) {
  await tx((s) => s.body.put(rec));
  state.body = sortBody([...state.body.filter((x) => x.id !== rec.id), rec]);
}
export async function deleteBody(id) {
  await tx((s) => s.body.delete(id));
  state.body = state.body.filter((x) => x.id !== id);
}

export const exportData = (now) => makeBackup(state, now);
export async function importData(d) {
  const next = { program: ensureProgram(d.program), cycle: d.cycle, settings: { ...defaultSettings(), ...d.settings }, active: d.active || null };
  await tx((s) => {
    for (const st of Object.values(s)) st.clear();
    for (const k of KEYS) s.kv.put(next[k], k);
    d.sessions.forEach((x) => s.sessions.put(x));
    d.body.forEach((x) => s.body.put(x));
  });
  Object.assign(state, next, { sessions: sorted(d.sessions), body: sortBody([...d.body]) });
}
