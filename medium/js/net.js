// Réseau réel : Firebase Realtime Database + connexion anonyme (même base et mêmes chemins que Le Siècle Noir).
// Tout circule en JSON texte, car Firebase supprime les tableaux vides.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, set, get, update, onValue, onDisconnect, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getDatabase(app);
export let uid = null;
export let connected = false;
let offset = 0, room = null;
export const now = () => Date.now() + offset;
const R = (code, path) => ref(db, `rooms/${code}/${path}`);
const parse = (v) => { if (v == null) return null; try { return JSON.parse(v); } catch { return null; } };

export function init() {
  onValue(ref(db, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });
  onValue(ref(db, ".info/connected"), (s) => { connected = s.val() === true; if (connected && room) present(); });
  return new Promise((resolve, reject) => {
    onAuthStateChanged(auth, (u) => { if (u) { uid = u.uid; resolve(uid); } else signInAnonymously(auth).catch(reject); });
  });
}
function present() {
  const m = R(room, `members/${uid}`);
  onDisconnect(m).update({ online: false, seen: serverTimestamp() });
  return update(m, { online: document.visibilityState !== "hidden", seen: serverTimestamp() });
}
export async function getMeta(code) { return (await get(R(code, "meta"))).val(); }
export const createRoom = (code) => set(R(code, "meta"), { host: uid, created: serverTimestamp() });
export async function joinRoom(code, member) {
  await update(R(code, `members/${uid}`), { ...member, online: true, seen: serverTimestamp() });
  room = code; await present();
}
export const setOnline = (code, online) => update(R(code, `members/${uid}`), { online, seen: serverTimestamp() });
export function leave(code) { room = null; return setOnline(code, false); }
export const setHost = (code) => update(R(code, "meta"), { host: uid });

export const listenMeta = (code, cb) => onValue(R(code, "meta"), (s) => cb(s.val()));
export const listenMembers = (code, cb) => onValue(R(code, "members"), (s) => cb(s.val()));
export const listenState = (code, cb) => onValue(R(code, "state"), (s) => cb(s.exists() ? parse(s.val().json) : null));
export const listenPrivate = (code, cb) => onValue(R(code, `private/${uid}`), (s) => cb(parse(s.val())));
export const listenAct = (code, u, cb) => onValue(R(code, `input/${u}`), (s) => cb(parse((s.val() || {}).act)));

export const sendAct = (code, act) => set(R(code, `input/${uid}/act`), JSON.stringify(act));
export async function readState(code) { const s = await get(R(code, "state")); return s.exists() ? parse(s.val().json) : null; }
export const writeState = (code, st) => set(R(code, "state"), { seq: st.seq, json: JSON.stringify(st) });
export async function readPrivate(code, u) { return parse((await get(R(code, `private/${u}`))).val()); }
export const writePrivate = (code, u, data) => set(R(code, `private/${u}`), JSON.stringify(data));
