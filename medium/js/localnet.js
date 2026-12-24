// Réseau de test, sans Internet : plusieurs onglets du même navigateur jouent ensemble (index.html?local=Nom).
// Mêmes fonctions que net.js ; la « base » est dans localStorage.
export const uid = "local-" + (new URLSearchParams(location.search).get("local") || "a").replace(/\W/g, "_");
export const connected = true;
export const now = () => Date.now();
const K = "md-test:", subs = [];
const read = (p) => { const v = localStorage.getItem(K + p); return v == null ? null : JSON.parse(v); };
const all = (p) => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(K + p + "/")) o[k.slice((K + p + "/").length)] = JSON.parse(localStorage.getItem(k)); } return Object.keys(o).length ? o : null; };
const fire = (p) => subs.forEach((s) => { if (p === s.p || p.startsWith(s.p + "/")) setTimeout(() => s.on && s.cb(s.get()), 0); });
const write = async (p, v) => { localStorage.setItem(K + p, JSON.stringify(v)); fire(p); };
addEventListener("storage", (e) => { if (e.key && e.key.startsWith(K)) fire(e.key.slice(K.length)); });
const sub = (p, get, cb) => { const s = { p, get, cb, on: true }; subs.push(s); setTimeout(() => cb(get()), 0); return () => { s.on = false; }; };
const one = (p, cb) => sub(p, () => read(p), cb);

export const init = async () => uid;
export const getMeta = async (c) => read(`${c}/meta`);
export const createRoom = (c) => write(`${c}/meta`, { host: uid, created: Date.now() });
export const joinRoom = (c, m) => { addEventListener("pagehide", () => setOnline(c, false)); return write(`${c}/members/${uid}`, { ...(read(`${c}/members/${uid}`) || {}), ...m, online: true }); };
export const setOnline = (c, online) => write(`${c}/members/${uid}`, { ...(read(`${c}/members/${uid}`) || {}), online });
export const leave = (c) => setOnline(c, false);
export const setHost = (c) => write(`${c}/meta`, { ...read(`${c}/meta`), host: uid });
export const listenMeta = (c, cb) => one(`${c}/meta`, cb);
export const listenMembers = (c, cb) => sub(`${c}/members`, () => all(`${c}/members`), cb);
export const listenState = (c, cb) => one(`${c}/state`, cb);
export const listenPrivate = (c, cb) => one(`${c}/private/${uid}`, cb);
export const listenAct = (c, u, cb) => one(`${c}/act/${u}`, cb);
export const sendAct = (c, a) => write(`${c}/act/${uid}`, a);
export const readState = async (c) => read(`${c}/state`);
export const writeState = (c, st) => write(`${c}/state`, st);
export const readPrivate = async (c, u) => read(`${c}/private/${u}`);
export const writePrivate = (c, u, d) => write(`${c}/private/${u}`, d);
export const wipe = () => Object.keys(localStorage).filter((k) => k.startsWith(K)).forEach((k) => localStorage.removeItem(k)); // une seule partie gardée à la fois
