// Les règles, sans affichage ni réseau. Seul l'appareil de l'hôte (l'arbitre) exécute apply() et tick().
//
// « Que pense Johnny ? » Une personne tirée au sort répond en secret à une question dont la réponse est un nombre.
// Les autres ne cherchent pas la bonne réponse : ils cherchent le nombre qu'elle a écrit. Les plus proches marquent.
// 3 ou 4 joueurs : 3 points au plus proche. 5 ou 6 : 3 et 2. À partir de 7 : 3, 2 et 1. À égalité, mêmes points.
// La dernière question, « Que pense tout le monde ? », vise le milieu de toutes les réponses et compte double.
// À 2 : on joue ensemble, pour un seul score (st.duo). 3, 2 ou 1 point selon que les deux nombres sont proches ; à la dernière question, chacun essaie d'écrire le même nombre que l'autre.
import { BANK } from "./questions.js";

export const GAME = "medium", VERSION = 2;
export const MIN = 2, MAX = 12, HEADS = 12, TIMES = [30, 45, 60], INTRO_MS = 3400, LATE_MS = 15000, GRACE_MS = 1500, TOP = 1e30;
export const points = (n) => (n >= 7 ? [3, 2, 1] : n >= 5 ? [3, 2] : [3]);
export const lapsFor = (n) => (n <= 2 ? 4 : n === 3 ? 3 : n <= 6 ? 2 : 1);

// ---------- les questions ----------
export const ALL = Object.entries(BANK).flatMap(([theme, l]) => l.map(([t, u, a, note = "", f = ""]) => {
  const open = typeof a === "string", v = open ? null : a;
  return { t, u, v, about: open ? +a.slice(1) : a, note, theme: f.includes("a") ? "dates" : theme, kind: theme === "autre" ? "autre" : open ? "avis" : "vrai", r: f.includes("r"), y: f.includes("a"), x: f.includes("x"), live: f.includes("t") };
}));
// La phrase telle qu'on la lit, la même pour tous : N devient le prénom du joueur dont on parle, jamais celui qui répond.
export const phrase = (q, name) => q.t.replace(/\bN\b/g, () => name);
export const mark = (t) => { let h = 7; for (const c of t) h = (h * 41 + c.charCodeAt(0)) % 46656; return h.toString(36).padStart(3, "0"); };
const seen = (used, t) => { const m = mark(t); for (let i = 0; i < used.length; i += 3) if (used.startsWith(m, i)) return true; return false; };

// Surtout des questions concrètes, avec une vraie réponse : environ sept sur dix. Un avis ou une question sur un autre joueur est toujours suivi d'une question concrète.
// Jamais un thème vu dans les trois dernières.
export const isNoel = (t) => { const d = new Date(t), m = d.getMonth(); return m === 11 || (m === 0 && d.getDate() <= 6); }; // les questions de Noël ne sortent pas en juillet
export function drawQuestion(st, rand, { all = false, noel = true } = {}) {
  const ok = (q) => (st.opts.piment || !q.x) && (noel || q.theme !== "noel") && (!all || q.kind !== "autre"), last = st.recent || [];
  let pool = ALL.filter((q) => ok(q) && !seen(st.used, q.t));
  if (pool.length < 12) { st.used = st.used.slice(-60); pool = ALL.filter((q) => ok(q) && !seen(st.used, q.t)); }
  const themes = last.map((x) => x.theme), x = last.length && last.at(-1).kind === "vrai" ? rand() : 1, k = x < 0.24 && !all ? "autre" : x < 0.42 ? "avis" : "vrai";
  let best = pool.filter((q) => q.kind === k && !themes.includes(q.theme));
  if (!best.length) best = pool.filter((q) => !themes.includes(q.theme));
  if (!best.length) best = pool;
  // avec piment, une ou deux questions coquines par partie
  const hot = best.filter((q) => q.x), q = any(hot.length && rand() < 0.2 ? hot : best, rand);
  st.used = (st.used + mark(q.t)).slice(-1500); st.recent = [...last, { theme: q.theme, kind: q.kind }].slice(-3);
  return q;
}

// ---------- les nombres ----------
const NB = "\u202f";
export const digits = (n) => { const [a, b] = String(+n.toFixed(2)).split("."); return a.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (b ? "," + b : ""); };
const BIG = [[1e27, "milliard de milliards de milliards"], [1e18, "milliard de milliards"], [1e9, "milliard"], [1e6, "million"]];
// « 77 millions » : en mots dès le million, quand ça tombe à peu près rond.
export function words(n) {
  for (const [k, w] of BIG) if (n >= k * 0.9999) {
    const x = +(n / k).toPrecision(n >= 1e15 ? 3 : 15), short = +x.toFixed(x < 100 ? 2 : 1);
    if (n < 1e15 && Math.abs(short - x) > 1e-9) return null;
    return digits(short) + "\u00a0" + (short >= 2 ? w.replace(/^(\w+)/, "$1s") : w);
  }
  return null;
}
export function show(n, q) {
  if (n == null) return "";
  if (q && q.y) return String(Math.round(n));
  const w = words(n), s = w || digits(n); let u = (q && q.u) || "";
  if (!u) return s;
  if (u === "€") return w ? s + " d'euros" : s + "\u00a0€";
  if (u === "sur 100") return s + "\u00a0sur\u00a0100";
  if (n < 2 && u.length > 3 && u !== "fois") u = u.replace(/s$/, "");
  if (n < 2 && u === "ans") u = "an";
  if (w && u === "ans") u = "années";
  return w ? `${s} ${/^[aeiouyhœéè]/i.test(u) ? "d'" : "de "}${u}` : `${s}\u00a0${u}`;
}
export function read(txt, q) { // ce que l'on a tapé → un nombre, ou null
  const s = String(txt ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return null;
  const n = +s;
  return Number.isFinite(n) && n >= 0 && n <= (q && q.u === "sur 100" ? 100 : q && q.y ? 9999 : TOP) ? n : null;
}
export const dist = (q, a, b) => (q.r ? Math.abs(Math.log(Math.max(a, 1)) - Math.log(Math.max(b, 1))) : Math.abs(a - b));
const eq = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
export function middle(q, list) { // le milieu de toutes les réponses : une réponse folle ne le fait pas bouger
  const l = [...list].sort((a, b) => a - b), k = l.length >> 1;
  if (l.length % 2) return l[k];
  const m = q.r ? Math.sqrt(Math.max(l[k - 1], 1) * Math.max(l[k], 1)) : (l[k - 1] + l[k]) / 2;
  return q.y ? Math.round(m) : q.r ? +m.toPrecision(3) : +m.toFixed(2);
}
// Du plus proche au plus loin, avec le rang et les points. À égalité, même rang et mêmes points, et le rang d'après saute.
export function rank(q, target, list, prize) {
  const l = list.map(([u, n]) => ({ u, n, d: dist(q, n, target) })).sort((a, b) => a.d - b.d);
  l.forEach((x, i) => { x.k = i && eq(x.d, l[i - 1].d) ? l[i - 1].k : i; x.p = prize[x.k] || 0; });
  return l.map(({ d, ...x }) => x);
}
// À 2, il n'y a pas de « plus proche » : c'est l'écart entre les deux nombres qui compte.
export function near(q, a, b) {
  const d = Math.abs(a - b), [x, y, z] = q.y ? [1, 5, 12] : q.u === "sur 100" ? [3, 10, 20] : [0, 0, 0];
  if (eq(a, b)) return 3;
  if (x) return d <= x ? 3 : d <= y ? 2 : d <= z ? 1 : 0;
  const k = Math.max(a, b) / Math.max(Math.min(a, b), 0.5); // en nombre de fois ; à un près, c'est toujours tout près
  return k <= (q.r ? 1.5 : 1.1) ? 3 : k <= (q.r ? 3 : 1.35) || d <= 1 ? 2 : k <= (q.r ? 10 : 2) ? 1 : 0;
}
export const DUO_MAX = 4 * 2 * 3 + 6;
// Les réponses ne sont pas lisibles à l'œil nu dans l'état partagé avant la révélation.
export const seal = (n) => [...String(n)].map((c) => String.fromCharCode(c.charCodeAt(0) + 49)).reverse().join("");
export const unseal = (s) => +[...s].reverse().map((c) => String.fromCharCode(c.charCodeAt(0) - 49)).join("");

// ---------- état de la salle ----------
export const newRoom = () => ({ game: GAME, v: VERSION, seq: 0, phase: "lobby", seats: [], bots: {}, face: {}, opts: { time: 30, piment: false }, used: "", recent: [], done: {}, wins: {} });
export const isBot = (st, u) => !!(st.bots && st.bots[u]);
export const here = (st, on) => st.seats.filter((u) => isBot(st, u) || on(u)).slice(0, MAX);
export const playing = (st) => st.phase === "play" || st.phase === "reveal";
export const answerers = (st) => (st.esprit ? [st.esprit, ...st.guess] : st.guess);
// Ceux qu'on attend encore. La personne sur la sellette compte toujours : sans elle, pas de réponse à deviner.
export const waiting = (st, on) => answerers(st).filter((u) => !(u in st.sealed) && (u === st.esprit || isBot(st, u) || on(u)));
export const ranking = (st) => Object.entries(st.pts).map(([u, p]) => ({ u, p })).sort((a, b) => b.p - a.p).map((x, i, l) => ({ ...x, k: l.findIndex((y) => y.p === x.p) }));
export const startProblem = (st, on) => (here(st, on).length < MIN ? `Il faut au moins ${MIN} joueurs` : null);

function pickFace(st, u, want) {
  const taken = new Set(st.seats.filter((x) => x !== u).map((x) => st.face[x]));
  for (let k = 0; k < HEADS; k++) { const i = (((want | 0) + k) % HEADS + HEADS) % HEADS; if (!taken.has(i)) return i; }
  return (want | 0) % HEADS;
}
const any = (l, rand) => l[Math.floor(rand() * l.length)];
const remaining = (st, on) => here(st, on).reduce((s, u) => s + Math.max(0, st.laps - (st.turns[u] || 0)), 0);

// ---------- une question ----------
function draw(st, env) { // st.about : le joueur dont parle la question. Il connaît la vraie réponse, et doit deviner ce que l'autre imagine
  st.q = drawQuestion(st, env.rand, { all: st.kind !== "turn", noel: isNoel(env.now) });
  const l = st.guess.filter((u) => u !== st.about); st.about = st.q.kind === "autre" ? any(l.length ? l : st.guess, env.rand) : null;
}
function ask(st, env, kind, esprit, guess) {
  st.rid = (st.rid || 0) + 1; st.phase = "play"; st.kind = kind; st.esprit = esprit; st.guess = guess; st.sealed = {}; st.swap = false; st.late = false; st.res = null;
  draw(st, env);
  st.start = env.now + env.intro; st.deadline = st.start + st.opts.time * 1000;
  if (kind !== "tie") st.no++;
  st.total = st.no + (kind === "turn" ? remaining(st, env.online) : 0); // les passages qui restent, et la dernière question
}
export function nextRound(st, env) {
  const on = env.online, l = here(st, on).filter((u) => !st.duo || u in st.pts); // à deux, un troisième attend la partie suivante
  for (const u of l) if (!(u in st.pts)) { st.pts[u] = 0; st.turns[u] = Math.min(st.laps, ...Object.values(st.turns)); } // quelqu'un qui arrive en cours de partie
  if (l.length < 2) return finish(st);
  if (!st.finale) {
    let c = l.filter((u) => st.turns[u] < st.laps);
    if (c.length && (st.duo || l.length > 2)) {
      const low = Math.min(...c.map((u) => st.turns[u])); c = c.filter((u) => st.turns[u] === low);
      if (c.length > 1) c = c.filter((u) => u !== st.last);
      const u = any(c, env.rand); st.last = u;
      return ask(st, env, "turn", u, l.filter((x) => x !== u));
    }
    st.finale = true;
    return ask(st, env, "all", null, l);
  }
  if (st.duo) return finish(st);
  const top = Math.max(...Object.values(st.pts)), tied = Object.keys(st.pts).filter((u) => st.pts[u] === top), can = tied.filter((u) => l.includes(u));
  if (can.length < 2 || (st.ties = (st.ties || 0) + 1) > 3) return finish(st);
  const rest = l.filter((u) => !can.includes(u)), low = Math.min(...rest.map((u) => st.pts[u]));
  return rest.length ? ask(st, env, "tie", any(rest.filter((u) => st.pts[u] === low), env.rand), can) : ask(st, env, "tie", null, can);
}
function finish(st) {
  st.phase = "end"; st.deadline = 0;
  const top = Math.max(...Object.values(st.pts)); st.win = Object.keys(st.pts).filter((u) => st.pts[u] === top);
  if (!st.duo) for (const u of st.win) st.wins[u] = (st.wins[u] || 0) + 1;
}
function reveal(st, env) {
  const got = st.guess.filter((u) => u in st.sealed).map((u) => [u, unseal(st.sealed[u])]);
  const target = st.esprit ? unseal(st.sealed[st.esprit]) : middle(st.q, got.map((x) => x[1]));
  const base = st.kind === "tie" ? [1] : points(answerers(st).length).map((p) => p * (st.kind === "all" ? 2 : 1));
  const list = rank(st.q, target, got, base);
  let gain = 0;
  if (st.duo) { // un seul score : les deux joueurs ont toujours les mêmes points
    gain = st.kind === "all" ? (got.length > 1 ? 2 * near(st.q, got[0][1], got[1][1]) : 0) : got.length ? near(st.q, got[0][1], target) : 0;
    for (const x of list) x.p = 0;
    for (const u in st.pts) st.pts[u] += gain;
  } else for (const x of list) st.pts[x.u] = (st.pts[x.u] || 0) + x.p;
  if (st.kind === "turn") st.turns[st.esprit]++;
  st.res = { target, list, gain, none: st.guess.filter((u) => !(u in st.sealed)) };
  st.phase = "reveal"; st.at = env.now; st.deadline = 0;
  st.log.push({ t: st.q.t, u: st.q.u, y: st.q.y, r: st.q.r, v: st.q.v, a: st.about, e: st.esprit, kind: st.kind, n: target, l: list });
}
const enough = (st) => (st.esprit ? st.esprit in st.sealed : Object.keys(st.sealed).length > 1);

// env : { now, rand, intro, online(u), boss(u), tv(u) }. Renvoie true si l'état a changé.
export function apply(st, env, u, a) {
  const boss = env.boss(u), stale = a.rid !== st.rid;
  switch (a.t) {
    case "hi":
      if (env.tv(u) || st.seats.includes(u)) return false;
      st.seats.push(u); st.face[u] = pickFace(st, u, a.face ?? st.seats.length - 1); return true;
    case "face": if (!st.seats.includes(u)) return false; st.face[u] = pickFace(st, u, (st.face[u] | 0) + 1); return true;
    case "opts":
      if (!boss || st.phase !== "lobby") return false;
      if (TIMES.includes(a.time)) st.opts.time = a.time;
      if (typeof a.piment === "boolean") st.opts.piment = a.piment;
      return true;
    case "bots": {
      if (!boss || st.phase !== "lobby") return false;
      const n = Math.max(1, 3 - here(st, env.online).length); // seul, on essaie le vrai jeu : à trois
      for (let i = 0; i < n && here(st, env.online).length < MAX; i++) { const free = BOTS.filter((b) => !Object.values(st.bots).includes(b)); if (!free.length) break; const id = "bot-" + mark(free[0]); st.bots[id] = free[0]; st.seats.push(id); st.face[id] = pickFace(st, id, BOTS.indexOf(free[0]) * 5 + 3); }
      return true;
    }
    case "nobots": if (!boss || st.phase !== "lobby") return false; st.seats = st.seats.filter((x) => !isBot(st, x)); st.bots = {}; return true;
    case "start": {
      const l = here(st, env.online);
      if (!boss || playing(st) || l.length < MIN) return false;
      st.seats = [...st.seats.filter((x) => l.includes(x)), ...st.seats.filter((x) => !l.includes(x))];
      Object.assign(st, { gid: (st.gid || 0) + 1, no: 0, duo: l.length === 2, laps: lapsFor(l.length), pts: Object.fromEntries(l.map((x) => [x, 0])), turns: Object.fromEntries(l.map((x) => [x, 0])), finale: false, ties: 0, last: st.last || null, log: [], win: null });
      nextRound(st, env); return true;
    }
    case "lobby": if (!boss || st.phase === "lobby") return false; st.phase = "lobby"; st.deadline = 0; return true;
    case "answer": {
      if (stale || st.phase !== "play" || !answerers(st).includes(u)) return false;
      const n = read(a.n, st.q); if (n == null) return false;
      st.sealed[u] = seal(n);
      if (!waiting(st, env.online).length) reveal(st, env);
      return true;
    }
    case "swap": // une seule fois, et seulement la personne concernée : la question la gêne, on en tire une autre
      if (stale || st.phase !== "play" || u !== st.esprit || st.swap || st.esprit in st.sealed) return false;
      draw(st, env); st.swap = true; st.sealed = {}; st.rid++; st.start = env.now; st.deadline = env.now + st.opts.time * 1000; return true;
    case "skip": // passer une question bloquée
      if (stale || !boss || st.phase !== "play") return false;
      if (enough(st)) reveal(st, env); else giveUp(st, env);
      return true;
    case "next": if (stale || st.phase !== "reveal" || !(boss || u === st.esprit || (st.duo && u in st.pts))) return false; nextRound(st, env); return true;
  }
  return false;
}
// La personne sur la sellette n'a pas répondu : on passe à quelqu'un d'autre, sans rien compter.
function giveUp(st, env) { if (st.kind === "turn") { st.turns[st.esprit]++; st.no--; } if (st.kind === "all") { st.finale = true; } st.missed = { u: st.esprit, rid: st.rid + 1 }; nextRound(st, env); }

export function tick(st, env) {
  if (st.phase !== "play") return false;
  if (!waiting(st, env.online).length && enough(st)) { reveal(st, env); return true; } // quelqu'un est parti : on n'attend plus que les présents
  if (!st.deadline || env.now < st.deadline + GRACE_MS) return false;
  if (enough(st)) reveal(st, env);
  else if (!st.late) { st.late = true; st.deadline = env.now + LATE_MS; }
  else giveUp(st, env);
  return true;
}

// ---------- les robots ---------- (pour essayer le jeu tout seul)
const BOTS = ["Robert", "Ginette", "Kévin", "Huguette", "Brandon", "Marcel", "Josiane", "Gérard", "Simone"];
export function botMove(st, env) {
  const bots = Object.keys(st.bots || {}); if (!bots.length) return null;
  if (st.phase === "play") {
    if (env.now < st.start + 1500) return null;
    const u = answerers(st).find((x) => isBot(st, x) && !(x in st.sealed)); if (!u) return null;
    const q = st.q, r = env.rand;
    let n = q.y ? q.about + Math.round((r() + r() - 1) * 40) : q.u === "sur 100" ? Math.min(100, Math.max(0, q.about + (r() + r() - 1) * 60)) : q.about * Math.exp((r() + r() + r() - 1.5) * 1.3);
    if (!q.y) { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(n, 1))) - 1)); n = Math.max(1, Math.round(n / p) * p); }
    return { u, a: { t: "answer", rid: st.rid, n: n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 0 }) } };
  }
  return null;
}

// ---------- à la fin ---------- des petits prix, jamais une moquerie
export function awards(st) {
  const out = [], turns = st.log.filter((g) => g.e && g.l.length), alive = (u) => u in st.pts;
  // la connexion : la réponse la plus proche, en proportion, de toute la partie
  let best = null;
  for (const g of turns) for (const x of g.l) if (alive(x.u) && alive(g.e)) { const e = g.y ? Math.abs(x.n - g.n) / 50 : g.u === "sur 100" ? Math.abs(x.n - g.n) / 100 : Math.abs(Math.log((x.n + 1) / (g.n + 1))); if (!best || e < best.e) best = { id: "lien", e, u: x.u, v: g.e, n: x.n, m: g.n, g }; }
  if (best && best.e < 0.35) out.push(best);
  // le mystère : la personne sur la sellette que personne n'a approchée
  let far = null;
  for (const g of turns) if (alive(g.e) && !g.y && g.l.length > 1) { const e = Math.min(...g.l.map((x) => Math.abs(Math.log((x.n + 1) / (g.n + 1))))); if (e > 0.5 && (!far || e > far.e)) far = { id: "mystere", e, u: g.e, n: g.n, g }; }
  if (far) out.push(far);
  // le savoir : la personne qui a donné la bonne réponse, ou presque
  let know = null;
  for (const g of turns) if (alive(g.e) && g.v != null) { const e = g.y ? Math.abs(g.n - g.v) / 60 : Math.abs(Math.log((g.n + 1) / (g.v + 1))); if (!know || e < know.e) know = { id: "savoir", e, u: g.e, n: g.n, g }; }
  if (know && know.e < 0.12) out.push(know);
  return out;
}
