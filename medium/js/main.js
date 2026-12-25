// L'application : accueil, salon, partie.
import * as E from "./engine.js";
import { head, COUNT } from "./heads.js";
import { qrSvg } from "./qr.js";
import { makeHost, bossOf, isTv, TV } from "./host.js";
import { play, buzz, unlock, isMuted, setMuted, isMusic, setMusic, music, isReady } from "./sound.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const params = new URLSearchParams(location.search);
const TELE = params.has("tele"), FAST = params.has("rapide"), LOCAL = params.get("local"); // TELE : le grand écran ; local et rapide : pour les essais
const PRE = LOCAL ? `md_${LOCAL}_` : "md_", ROOM = TELE ? "teleroom" : "room";
const store = { get(k) { try { return localStorage.getItem(PRE + k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(PRE + k) : localStorage.setItem(PRE + k, v); } catch {} } };

let net = null, host = null, ready = null;
let code = null, meta = null, members = {}, st = null;
let pending = null, lastId = 0, hostGone = 0, unsub = [], wake = null;
let mine = { rid: 0, n: null, edit: false };        // ma réponse à cette question
let rv = { rid: 0, n: 0, target: true, done: true }, rvT = []; // la révélation, réponse par réponse

const uid = () => net && net.uid;
const plain = (u) => (isTv(members[u]) ? "La télé" : (members[u] && members[u].name) || (st && st.bots && st.bots[u]) || "?");
const name = (u) => esc(plain(u));
const online = (u) => !!(st && E.isBot(st, u)) || (!!members[u] && !isTv(members[u]) && members[u].online !== false);
const alive = (u) => !!members[u] && members[u].online !== false;
const hasTv = () => Object.values(members).some((m) => isTv(m) && m.online !== false);
const boss = () => meta && bossOf(members, meta.host);
const isBoss = () => TELE || boss() === uid();
const isHost = () => meta && meta.host === uid();
const s = (n) => (n > 1 ? "s" : "");
const pts = (n) => `${n} point${s(n)}`;
const names = (l) => { const n = l.map(name); return n.length > 1 ? n.slice(0, -1).join(", ") + " et " + n.at(-1) : n[0] || ""; };
const face = (u, o) => head(st.face[u] ?? 0, o);
const sfx = (n, x) => { if (TELE || !hasTv()) play(n, x); }; // avec une télé, c'est elle qui fait les bruits
const other = () => name(Object.keys(st.pts).find((u) => u !== uid())); // à deux : l'autre
const isMe = () => !!st && st.esprit === uid(), plays = () => E.answerers(st).includes(uid());
const ph = (g, u) => E.phrase({ t: esc(g.t) }, u ? name(u) : "").replace(/[^\s<>]+-(?:t-)?(?:tu|il|elle|on|ils|elles)(?=[\s,?])/g, '<span class="nb">$&</span>'); // « y a-t-il » ne se coupe pas
const q = () => st.q, asked = () => ph(st.q, st.about);

// ---------- connexion ----------
function connect() { return (ready ??= import(LOCAL ? "./localnet.js" : "./net.js").then(async (m) => { await m.init(); net = m; }).catch((e) => { ready = null; throw e; })); }
function say(t) { $("#home-msg").textContent = t; }
let toastT;
function toast(t) { $("#toast").textContent = t; $("#toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => ($("#toast").hidden = true), 3200); }
function show(id) { document.body.dataset.screen = id; for (const x of ["home", "lobby", "game"]) $("#" + x).hidden = x !== id; if (id !== "game") { document.body.dataset.role = ""; document.body.dataset.phase = ""; tint("#F25C3B"); } }
const tint = (c) => ($("meta[name=theme-color]").content = c); // la barre du téléphone suit la couleur de l'écran

async function enter(create) {
  const n = TELE ? TV : $("#in-name").value.trim();
  if (!n || (!TELE && n === TV)) { say("Écris d'abord ton prénom."); $("#in-name").focus(); return; }
  if (!TELE) store.set("name", n);
  let c = $("#in-code").value.trim().toUpperCase();
  if (!create && !/^[A-Z]{4}$/.test(c)) { say(c ? "Le code fait 4 lettres." : "Tape le code de la partie, ou crée la tienne."); $("#in-code").focus(); return; }
  say(create ? "Création de la partie…" : "Connexion…");
  $("#btn-create").disabled = $("#btn-join").disabled = true;
  try {
    await connect();
    if (create) {
      const abc = "ABCDEFGHJKLMNPRSTUVWXYZ";
      do c = Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join(""); while (await net.getMeta(c));
      await net.createRoom(c);
      await net.joinRoom(c, { name: n, joined: Date.now() });
      const r = E.newRoom(); r.used = store.get("used") || ""; // les questions déjà vues sur ce téléphone ne ressortent pas
      if (!TELE) { r.seats = [net.uid]; r.face[net.uid] = myFace(); }
      await net.writeState(c, r);
    } else {
      if (!(await net.getMeta(c))) { say(`Aucune partie avec le code ${c}.`); store.set(ROOM, null); return; }
      await net.joinRoom(c, { name: n, joined: Date.now() });
      const r = await net.readState(c);
      if (r && r.game !== E.GAME) { net.leave(c); say("Ce code est celui d'un autre jeu."); store.set(ROOM, null); return; }
    }
    say("");
    open(c);
  } catch (e) { console.error(e); say("Connexion impossible. Vérifie ton réseau et réessaie."); }
  finally { $("#btn-create").disabled = $("#btn-join").disabled = false; }
}
const myFace = () => { const f = +store.get("face"); return store.get("face") != null && f >= 0 && f < COUNT ? f : Math.floor(Math.random() * COUNT); };

const query = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k}=${encodeURIComponent(v)}`)).join("&");
const link = (c, o = {}) => `${location.origin + location.pathname}?${query({ ...o, r: c })}`;
const here = () => ({ local: LOCAL, tele: TELE, rapide: FAST });
function open(c) {
  code = c; st = null;
  store.set(ROOM, c);
  history.replaceState(null, "", link(c, here()));
  host = makeHost(net, c, () => members, FAST ? { botDelay: 60, intro: 0 } : {});
  unsub = [
    net.listenMeta(c, (m) => { meta = m; host.wanted = isHost(); if (host.wanted) host.become(); else host.stop(); render(); }),
    net.listenMembers(c, (m) => { members = m || {}; host.sync(); render(); }),
    net.listenState(c, (x) => { if (x && x.game === E.GAME && x.v === E.VERSION) { const p = st; st = x; onState(p); } }),
  ];
  keepAwake();
}
async function quit() {
  if (!(await question("Quitter la partie ?", "Tu pourras revenir avec le code.", "Quitter"))) return;
  unsub.forEach((f) => f && f()); host.stop(); store.set(ROOM, null);
  try { await Promise.race([net.leave(code), new Promise((r) => setTimeout(r, 1500))]); } catch {}
  const k = query(here()); location.href = location.pathname + (k ? "?" + k : "");
}
function act(t, data = {}) {
  lastId = Math.max(Date.now(), lastId + 1, ((st && st.done[uid()]) || 0) + 1);
  pending = { id: lastId, at: Date.now(), t };
  net.sendAct(code, { id: lastId, t, ...data }).catch((e) => { console.error(e); toast("Action non envoyée, réessaie."); });
}
const move = (t, data = {}) => act(t, { rid: st.rid, ...data });

async function keepAwake() {
  if (!code || wake || !navigator.wakeLock || document.hidden) return;
  try { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => (wake = null)); } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (!code) return;
  if (!LOCAL) net.setOnline(code, !document.hidden).catch(() => {});
  if (!document.hidden) keepAwake();
});

let offSince = 0;
// Si l'hôte est parti (ou ne répond plus), un autre appareil prend le relais.
setInterval(() => {
  if (!code || !meta || !st) return;
  host.tick(); drawTime();
  music(TELE && (st.phase === "lobby" || st.phase === "play"));
  offSince = net.connected ? 0 : offSince || Date.now();
  $("#offline").hidden = !offSince || Date.now() - offSince < 2500;
  if (isHost() || !net.connected || document.hidden) { hostGone = 0; return; }
  const stuck = pending && Date.now() - pending.at > 6000;
  if (alive(meta.host)) hostGone = 0; else hostGone ||= Date.now();
  const first = Object.keys(members).filter(alive).sort()[0] === uid();
  if (stuck || (hostGone && first && Date.now() - hostGone > 4000)) { hostGone = 0; if (pending) pending.at = Date.now(); net.setHost(code).catch((e) => console.error("relais", e)); }
}, 250);

// ---------- réactions aux changements ----------
function onState(p) {
  if (pending && st.done[uid()] >= pending.id) pending = null;
  if (!TELE && !st.seats.includes(uid()) && !pending) act("hi", { face: myFace() }); // se présenter à l'arbitre
  if (st.face[uid()] != null) store.set("face", st.face[uid()]);
  if (st.used) store.set("used", st.used);
  const on = E.playing(st), fresh = on && (!p || p.rid !== st.rid || p.gid !== st.gid);
  if (fresh) mine = { rid: st.rid, n: st.sealed[uid()] ? E.unseal(st.sealed[uid()]) : null, edit: false };
  if (p && (p.phase !== st.phase || fresh) && $("#dlg").open) $("#dlg").close();
  if (st.phase === "reveal" && (!p || p.phase !== "reveal" || p.rid !== st.rid)) startReveal(p);
  if (fresh && st.phase === "play") startIntro(p);
  if (st.phase !== "play") hideIntro();
  render();
  if (!p) return;
  if (fresh && st.missed && st.missed.rid === st.rid) toast(`${plain(st.missed.u)} n'a pas répondu, on passe à une autre question.`);
  if (fresh && st.swap && !isMe()) toast(`${plain(st.esprit)} a changé de question.`);
  if (st.phase === "play" && !fresh && Object.keys(st.sealed).length > Object.keys(p.sealed || {}).length) sfx("send");
  if (st.phase === "play" && st.late && !p.late && isMe()) { buzz([80, 60, 80]); toast("Vite, tout le monde t'attend !"); }
  if (st.phase === "lobby" && E.here(st, online).length > E.here(p, online).length) sfx("join");
  if (st.phase === "end" && p.phase !== "end") { scrollTo(0, 0); sfx("win"); buzz([60, 60, 60, 60, 200]); }
}

// Le tirage au sort : les têtes défilent, puis s'arrêtent sur quelqu'un.
let inT = [];
function hideIntro() { inT.forEach(clearTimeout); inT = []; $("#intro").hidden = true; }
function startIntro(p) {
  hideIntro();
  const left = st.start - net.now(), id = st.rid, el = $("#intro");
  const go = () => { hideIntro(); if (st.phase !== "play" || st.rid !== id) return; sfx("question"); if (plays()) buzz(40); render(); const i = $("#n"); if (i && matchMedia("(pointer:fine)").matches) i.focus(); };
  if (left < 600 || document.hidden) return go();
  const land = () => {
    const me = isMe(), all = st.kind === "all", tie = st.kind === "tie";
    el.className = me ? "me" : "";
    el.innerHTML = all ? `<div class="crowd">${st.guess.slice(0, 12).map((u) => face(u)).join("")}</div><p>Dernière question, points doublés</p><b>${st.duo ? "Écrivez<br>le même nombre !" : "Que pense<br>tout le monde ?"}</b>`
      : tie ? `<div class="crowd">${st.guess.map((u) => face(u)).join("")}</div><p>${names(st.guess)}, à égalité</p><b>${st.esprit ? `Que pense<br>${name(st.esprit)} ?` : "On départage !"}</b>`
      : `${face(st.esprit)}<p>${me ? (st.duo ? `${other()} va lire dans ta tête` : "Les autres vont lire dans ta tête") : "On lit dans la tête de"}</p><b>${me ? "C'est toi !" : name(st.esprit)}</b>`;
    el.hidden = false; void el.offsetWidth; el.classList.add("land"); sfx(all || tie ? "last" : "who"); if (me) buzz([60, 50, 120]);
  };
  inT.push(setTimeout(go, left));
  const pool = E.answerers(st);
  if (st.kind !== "turn" || left < 2400 || pool.length < 3) return land();
  let t = 0, k = 0; const spinning = left - 1700;
  while (t < spinning) { const i = k; inT.push(setTimeout(() => { const u = pool[(i * 5 + st.rid) % pool.length]; el.className = "spin"; el.innerHTML = `${face(u)}<p>On lit dans la tête de</p><b>${name(u)}</b>`; el.hidden = false; sfx("spin", i); }, t)); k++; t += 90 + k * k * 3; }
  inT.push(setTimeout(land, spinning));
}

// La révélation : du plus loin au plus proche, puis le nombre que la personne avait en tête, puis les points.
function startReveal(p) {
  rvT.forEach(clearTimeout); rvT = [];
  const id = st.rid, n = st.res.list.length, same = () => st && st.rid === id && st.phase === "reveal", late = Math.max(0, net.now() - st.at);
  if (!p || document.hidden || FAST) { rv = { rid: id, n, target: true, done: true }; return; }
  rv = { rid: id, n: 0, target: false, done: false };
  const step = Math.min(950, 7000 / Math.max(n, 1)), at = (ms, f) => rvT.push(setTimeout(() => { if (same()) { f(); render(); } }, Math.max(0, ms - late)));
  for (let i = 1; i <= n; i++) at(500 + i * step, () => { rv.n = i; sfx("show", Math.round((i * 14) / n)); });
  const end = 700 + n * step;
  at(end + 200, () => sfx("drum"));
  at(end + 1300, () => { rv.n = n; rv.target = true; sfx("target"); buzz(80); });
  at(end + 2500, () => { rv.done = true; const m = st.res.list.find((x) => x.u === uid()); if (m && m.p) buzz([40, 40, 90]); sfx("points"); });
}

function render() {
  if (!code || !st || !meta) return;
  if (st.phase === "lobby") { show("lobby"); renderLobby(); } else { show("game"); renderGame(); }
}
const html = new Map(); // n'écrit dans la page que ce qui a changé (chaque dessin a un numéro à lui : il ne compte pas)
const same = (h) => h.replace(/(id="|url\(#)([a-z])\d+/g, "$1$2");
const fr = (h) => h.replace(/(«) | (?=[!?:»;])(?![^<>]*>)/g, (_, g) => (g || "") + "\u00a0"); // pas de « ! » tout seul à la ligne
function put(k, h) { const v = same(h); if (html.get(k) === v) return false; html.set(k, v); $(k).innerHTML = fr(h); return true; }

// ---------- salon ----------
const tvAddress = () => `${location.host}${location.pathname.replace(/index\.html$/, "")}tv`;
const seg = (list, cur, key) => `<div class="seg">${list.map(([v, l]) => `<button type="button" data-${key}="${v}" aria-pressed="${cur === v}">${l}</button>`).join("")}</div>`;
function renderLobby() {
  $("#lobby-code").textContent = code;
  put("#qr", qrSvg(link(code), { dark: "#3A0E26", light: "#FFE9DC", size: 132 }));
  const all = E.here(st, online), h = isBoss(), me = uid(), bots = Object.keys(st.bots).length, extra = st.seats.filter(online).slice(E.MAX), n = all.length;
  put("#players", `<h2>${n ? `${n} joueur${s(n)}` : "On attend les joueurs…"}</h2><ul class="crew">${all.map((u) => `<li class="${u === me ? "me" : ""}">${u === me ? `<button data-do="face" aria-label="Changer de tête">${face(u)}</button>` : face(u)}<span>${name(u)}</span>${u === me ? "<small>changer</small>" : E.isBot(st, u) ? "<small>robot</small>" : ""}</li>`).join("")}</ul>
    ${extra.length ? `<p>Partie pleine (${E.MAX} joueurs) : ${names(extra)} regarde${extra.length > 1 ? "nt" : ""}.</p>` : ""}
    <p class="note">${n < E.MIN ? "Chacun son téléphone, et il faut être au moins 2." : `${n === 2 ? "<b>À 2, vous jouez ensemble,</b> pour un seul score. " : ""}${E.lapsFor(n) * n + 1} questions, ${Math.round((E.lapsFor(n) * n + 1) * 0.95)} minutes environ.`}</p>`);
  const set = $("#opts details"), openSet = set && set.open;
  if (put("#opts", `${h ? `<details><summary>Réglages : ${st.opts.piment ? "avec piment" : "toute la famille"}, ${st.opts.time} s</summary><div><fieldset><legend>Questions</legend>${seg([[false, "Toute la famille"], [true, "Avec piment"]], st.opts.piment, "piment")}</fieldset><fieldset><legend>Temps pour répondre</legend>${seg(E.TIMES.map((t) => [t, t + " s"]), st.opts.time, "time")}</fieldset></div></details>` : ""}
    <p class="extra">${TELE ? "" : hasTv() ? `<b class="pill on">Télé connectée</b>` : `<button class="pill" data-do="tvhelp">Télé ou tablette (facultatif)</button>`}${h && !TELE && n < E.MAX && (bots || n < E.MIN) ? `<button class="pill" data-do="bots">${bots ? "Encore un robot" : "Essayer avec des robots"}</button>` : ""}${h && bots ? `<button class="pill" data-do="nobots">Retirer les robots</button>` : ""}</p>`) && openSet) $("#opts details").open = true;
  const why = E.startProblem(st, online);
  put("#lobby-foot", h ? `<button class="btn" data-do="start" ${why ? "disabled" : ""}>${why || "Lancer la partie"}</button>` : `<p>${why ? why + "." : "Tout le monde est là ?"} <b>${name(boss())}</b> lance la partie.</p>`);
}

// ---------- partie ----------
const size = (t) => (t.length < 62 ? "l1" : t.length < 92 ? "l2" : "l3");
const title = (tag = "h2") => (st.duo && st.kind === "all" ? `<${tag} class="who">Écrivez <b>le même nombre !</b></${tag}>` : st.kind === "all" ? `<${tag} class="who">Que pense <b>tout le monde ?</b></${tag}>` : st.esprit ? `<${tag} class="who">Que pense <b>${name(st.esprit)} ?</b></${tag}>` : `<${tag} class="who"><b>On départage !</b></${tag}>`);
function renderGame() {
  const end = st.phase === "end", b = document.body.dataset;
  b.phase = st.phase; b.role = end ? "" : st.phase === "play" && isMe() ? "esprit" : ""; b.rv = st.phase === "reveal" ? (rv.done ? "done" : rv.target ? "target" : "run") : "";
  tint(b.role ? "#3A0E26" : "#F25C3B");
  const no = st.kind === "tie" ? "Départage" : st.kind === "all" ? "Dernière question, ×2" : `Question ${st.no} sur ${st.total}`;
  put("#g-top", `<span class="no">${end ? "Fin de la partie" : no}</span>${TELE ? `<b class="logo">Médium</b><span class="joincode">Pour rejoindre : <b>${esc(code)}</b></span><button class="pill" data-do="full">Plein écran</button>` : `<span class="time" hidden></span>`}<button class="pill" data-do="menu">Menu</button>`);
  if (end) drawEnd(); else if (st.phase === "play") drawPlay(); else drawReveal();
  drawTime();
}

function ticks() { return `<ul class="ticks">${E.answerers(st).map((u) => { const ok = u in st.sealed; return `<li class="${ok ? "ok" : ""} ${online(u) ? "" : "off"} ${u === st.esprit ? "esprit" : ""}">${face(u)}<span>${name(u)}</span></li>`; }).join("")}</ul>`; }
function drawPlay() {
  const me = isMe(), p = plays(), sent = p && mine.n != null && !mine.edit, big = !st.esprit ? "" : face(st.esprit, { cls: "big", center: TELE ? `<text x="172" y="232" text-anchor="middle" class="qm">?</text>` : "" });
  const text = `<p class="q ${size(asked())}">${asked()}</p>`;
  const wait = E.waiting(st, online), left = wait.filter((u) => u !== uid());
  if (TELE) {
    put("#g-main", `<div class="tv-q">${title()}${text}<p class="tip">${st.duo && st.kind === "all" ? "Sans vous parler ! Plus vos deux nombres sont proches, plus vous marquez." : st.kind === "all" ? "Tout le monde répond. Les plus proches du milieu marquent double." : st.kind === "tie" ? `${names(st.guess)}, départagez-vous.` : `Écrivez le nombre que ${name(st.esprit)} a en tête, pas la bonne réponse.`}</p></div><div class="tv-h">${big || `<div class="crowd">${st.guess.map((u) => face(u)).join("")}</div>`}<span class="time" hidden></span></div>${ticks()}`);
    put("#g-bar", nudge(wait)); return;
  }
  const hd = me ? `<h2 class="who">C'est toi, <b>${name(uid())} !</b></h2>` : title();
  const tip = me ? (st.kind === "tie" ? "Réponds sincèrement : tu vas les départager." : `Réponds ce que tu penses vraiment. ${st.duo ? `${other()} cherche` : "Les autres cherchent"} ton nombre.`) : st.duo && st.kind === "all" ? `Sans vous parler ! Quel nombre va écrire <b>${other()}</b> ?` : st.kind === "all" ? "Vise le milieu de toutes les réponses. Les plus proches marquent double." : !st.esprit ? "Vise le milieu de vos réponses." : st.about === uid() ? `Toi, tu sais. Mais quel nombre va écrire <b>${name(st.esprit)}</b> ?` : st.q.v == null ? `Écris le nombre que <b>${name(st.esprit)}</b> va écrire.` : `Même si tu connais la réponse, écris le nombre que <b>${name(st.esprit)}</b> va écrire.`;
  const top = `<div class="phone-q"><div class="ttl">${st.esprit ? face(st.esprit) : ""}${hd}</div>${text}`;
  let body;
  if (!p) body = `<p class="tip">${st.kind === "tie" ? `${names(st.guess)} jouent pour la première place.` : "Tu joues à la prochaine question."}</p>${ticks()}`;
  else if (sent) body = `<div class="sent"><p>${me ? "Tu as répondu" : "Ton idée"}</p><b class="${E.show(mine.n, q()).length > 16 ? "long" : ""}">${E.show(mine.n, q())}</b><button class="link" data-do="edit">Changer</button></div><p class="tip">${left.length ? `On attend ${left.length > 3 ? `${left.length} joueurs` : names(left)}…` : "C'est parti…"}</p>${ticks()}`;
  else body = `<form id="ans" novalidate><div class="box"><input id="n" aria-label="Ton nombre" inputmode="decimal" autocomplete="off" enterkeyhint="send" placeholder="${q().y ? "Une année" : "Ton nombre"}" maxlength="42" value="${mine.edit && mine.n != null ? pretty(plainN(mine.n)) : ""}">${q().u ? `<span>${q().u === "sur 100" ? "/ 100" : esc(q().u)}</span>` : ""}</div><div class="helper"><output id="w"></output>${q().y || q().u === "sur 100" ? "" : `<button type="button" class="zeros" data-do="zeros">+ 000</button>`}</div><button class="btn">Envoyer</button></form><p class="tip">${tip}</p>${me && !st.swap && st.kind === "turn" && mine.n == null ? `<button class="link" data-do="swap">Cette question me gêne, une autre</button>` : ""}`;
  if (put("#g-main", top + body + "</div>") && $("#n")) inWords();
  put("#g-bar", !p || sent ? nudge(left) : "");
}
const nudge = (l) => (isBoss() && l.length && Object.keys(st.sealed).length > 1 ? `<button class="link" data-do="skip">${E.isBot(st, st.esprit) || !st.esprit || st.esprit in st.sealed ? "Révéler sans attendre" : `Passer cette question`}</button>` : "");

const pretty = (v) => { const m = v.replace(/[^\d,.]/g, "").replace(".", ",").match(/^(\d*)(,\d{0,2})?/); return q().y ? m[1].slice(0, 4) : m[1].replace(/^0+(?=\d)/, "").slice(0, 31).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") + (m[2] || ""); };
const plainN = (n) => n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 2 });
function inWords() { const n = E.read($("#n").value, q()); $("#w").textContent = $("#n").value && n == null && q().u === "sur 100" ? "100 au maximum" : (n != null && !q().y && E.words(n)) || ""; }
document.addEventListener("input", (e) => {
  if (e.target.id !== "n") return;
  const i = e.target, end = i.selectionStart === i.value.length, v = pretty(i.value);
  if (v !== i.value) { const from = i.value.length - i.selectionStart; i.value = v; const at = end ? v.length : Math.max(0, v.length - from); i.setSelectionRange(at, at); }
  i.classList.toggle("long", v.length > 13); inWords();
});
function send(n) { mine = { rid: st.rid, n, edit: false }; play("tap"); move("answer", { n: plainN(n) }); if (document.activeElement) document.activeElement.blur(); render(); }

const bare = (n, g) => E.show(n, g.y ? g : { u: g.u === "€" ? "€" : "" }); // dans la liste, l'unité est déjà dans la question
function row(x, i, shown) {
  const me = x.u === uid(), v = bare(x.n, st.q);
  return `<li class="k${x.k} ${shown ? "in" : ""} ${rv.done && x.p ? "win" : ""} ${me ? "me" : ""}">${face(x.u)}<span class="nm">${name(x.u)}${me && !TELE ? " (toi)" : ""}</span><b class="${v.length > 15 ? "long" : ""}">${v}</b><em>${rv.done && x.p ? "+" + x.p : ""}</em></li>`;
}
function drawReveal() {
  const r = st.res, n = r.list.length, see = (i) => i >= n - rv.n, target = E.show(r.target, st.q), who = st.esprit ? name(st.esprit) : "", both = st.duo && !st.esprit && n > 1;
  const n0 = st.about && !E.isBot(st, st.about) ? name(st.about) : "", truth = st.q.v == null ? (n0 ? `<p class="truth ${rv.done ? "in" : ""}">${st.q.live ? `On vérifie ? <b>À toi, ${n0} !</b>` : `Et en vrai, <b>${n0} ?</b>`}</p>` : "") : `<p class="truth ${rv.done ? "in" : ""}">En vrai : <b>${E.show(st.q.v, st.q)}</b>${st.q.note ? `<small>${esc(st.q.note)}</small>` : ""}</p>`;
  const list = `<ol class="answers n${n}${st.duo ? " two" : ""}" style="--n:${Math.max(n, 1)};--h:${Math.ceil(n / 2)}">${r.list.map((x, i) => row(x, i, see(i))).join("")}</ol>${r.none.length ? `<p class="none">${names(r.none)} : pas de réponse à temps.</p>` : ""}${n ? "" : `<p class="none">Personne n'a tenté sa chance.</p>`}`;
  const hd = st.esprit ? face(st.esprit, { cls: "big", center: `<text x="172" y="232" text-anchor="middle" class="qm">${rv.target ? "!" : "?"}</text>` }) : `<div class="crowd">${st.guess.map((u) => face(u)).join("")}</div>`;
  const mind = `<div class="mind ${rv.target ? "on" : ""}">${hd}<p class="thought ${target.length > 15 ? "long" : target.length > 11 ? "mid" : ""}"><span>${st.esprit ? `${who} a répondu` : st.duo ? "Alors, le même nombre ?" : "Le milieu de vos réponses"}</span><b>${!rv.target ? "…" : both ? (r.list[0].n === r.list[1].n ? "Pareil !" : r.gain ? "Presque !" : "Pas du tout !") : target}</b></p></div>`;
  const text = `<p class="q small">${asked()}</p>`;
  const gain = st.duo ? `<p class="gain g${st.kind === "all" ? r.gain / 2 : r.gain} ${rv.done ? "in" : ""}"><b>+${r.gain}</b>${["Aucun point, tant pis.", "Pas si loin.", "Tout près !", "Dans le mille !"][st.kind === "all" ? r.gain / 2 : r.gain]}</p>` : "";
  const board = st.duo ? `<p class="board ${rv.done ? "in" : ""}"><b class="one">Votre score : ${Object.values(st.pts)[0]}</b></p>` : `<ol class="board ${rv.done ? "in" : ""}">${E.ranking(st).map((x) => `<li class="${x.u === uid() ? "me" : ""}"><i>${x.k + 1}</i>${name(x.u)}<b>${rv.done ? x.p : ""}</b></li>`).join("")}</ol>`;
  put("#g-main", TELE ? `<div class="r">${text}</div><div class="tv-q">${list}${gain}${truth}</div><div class="tv-h">${mind}</div>${board}` : `<div class="phone-r m${n}">${text}${mind}${list}${gain}${truth}${board}</div>`);
  const last = st.kind !== "turn", can = isBoss() || isMe() || (st.duo && !TELE);
  put("#g-bar", !rv.done ? "" : can ? `<button class="btn" data-do="next">${!last ? "Question suivante" : st.duo ? "Voir le résultat" : "Voir la suite"}</button>` : `<p>${names([...new Set([boss(), st.esprit].filter((u) => u && online(u) && !E.isBot(st, u)))]).replace(" et ", " ou ")} passe à la suite.</p>`);
}

// À deux : un seul score, et un mot pour le dire
const WORDS = [[26, "Un seul cerveau pour deux."], [20, "Vous vous connaissez par cœur !"], [14, "Belle connexion !"], [8, "Ça passe, avec des coupures."], [0, "Vous venez de vous rencontrer ?"]];
let record = 0, recordOf = 0;
function duoEnd() {
  const l = Object.keys(st.pts), p = Object.values(st.pts)[0];
  if (recordOf !== st.gid + code) { recordOf = st.gid + code; record = +store.get("duo") || 0; if (p > record) store.set("duo", p); }
  return `<div class="champ">${l.map((u) => face(u, { cls: "big" })).join("")}</div><p>${names(l)}, à vous deux</p><h2>${p} points sur ${E.DUO_MAX}</h2><p class="mot"><b>${WORDS.find(([n]) => p >= n)[1]}</b>${TELE || !record ? "" : p > record ? ` Nouveau record, l'ancien était de ${record}.` : ` Votre record : ${record}.`}</p>`;
}
function drawEnd() {
  const l = E.ranking(st), w = st.win, one = w.length === 1, champ = w.includes(uid());
  const about = (a) => `<small>${ph(a.g, a.g.a)}</small>`;
  const prize = E.awards(st).map((a) => a.id === "lien" ? `<li><span class="duo">${face(a.u)}${face(a.v)}</span><p><b>La connexion</b>${name(a.u)} a lu dans la tête de ${name(a.v)} : ${E.show(a.n, a.g)}${a.n === a.m ? ", pile son nombre" : ` contre ${E.show(a.m, a.g)}`}.${about(a)}</p></li>`
    : a.id === "mystere" ? `<li><span class="duo">${face(a.u)}</span><p><b>Le grand mystère</b>Personne n'a vu venir la réponse de ${name(a.u)} : ${E.show(a.n, a.g)}.${about(a)}</p></li>`
    : `<li><span class="duo">${face(a.u)}</span><p><b>Le puits de science</b>${name(a.u)} savait : ${E.show(a.n, a.g)}, en vrai ${E.show(a.g.v, a.g)}.${about(a)}</p></li>`).join("");
  const wins = Object.values(st.wins).reduce((x, y) => x + y, 0) > 1;
  put("#g-main", `<div class="end ${st.duo ? "duo-end" : ""}">${st.duo ? duoEnd() : `<div class="champ">${w.slice(0, 3).map((u) => face(u, { cls: "big" })).join("")}</div><p>${champ && !TELE ? "Tu lis dans les pensées" : one ? "Le grand médium, c'est" : "Les grands médiums sont"}</p><h2 class="${one ? "" : "many"}">${names(w)}</h2>
    <ol class="podium">${l.map((x) => `<li class="k${x.k} ${x.u === uid() ? "me" : ""}"><i>${x.k + 1}</i>${face(x.u)}<span>${name(x.u)}${wins && st.wins[x.u] ? `<small>${st.wins[x.u]} partie${s(st.wins[x.u])} gagnée${s(st.wins[x.u])}</small>` : ""}</span><b>${x.p}<span class="pt"> point${s(x.p)}</span></b></li>`).join("")}</ol>`}
    ${prize ? `<ul class="prizes">${prize}</ul>` : ""}${TELE ? "" : `<details><summary>Revoir les questions</summary>${played()}</details>`}</div>`);
  put("#g-bar", isBoss() ? `<button class="btn ghost" data-do="lobby">Salon</button><button class="btn" data-do="again">Rejouer</button>` : `<p><b>${name(boss())}</b> peut relancer une partie.</p>`);
}
const played = () => `<ul class="hist">${st.log.map((g) => `<li><b>${ph(g, g.a)}</b><span>${st.duo && !g.e ? "" : `${g.e ? name(g.e) : "Le milieu"} : ${E.show(g.n, g)}`}${g.v != null ? ` (en vrai ${E.show(g.v, g)})` : ""}${st.duo && !g.e ? "" : ". "}${g.l.map((x) => `${name(x.u)} ${E.show(x.n, g)}`).join(", ")}</span></li>`).join("")}</ul>`;

let lastSec = null;
function drawTime() {
  document.body.classList.toggle("slow", FAST || (st.phase === "play" && net.now() - st.start > 12000)); // « Passer » et « Révéler sans attendre » n'apparaissent que si ça traîne
  const el = $(TELE ? "#g-main .time" : "#g-top .time"); if (!el) return;
  const ms = st.phase === "play" && st.deadline && net.now() >= st.start - 100 ? st.deadline - net.now() : null, x = ms == null ? null : Math.max(0, Math.ceil(ms / 1000));
  el.hidden = x == null; if (x == null) { lastSec = null; return; }
  if (el.textContent !== String(x)) el.textContent = x;
  el.classList.toggle("low", x <= 8); el.style.setProperty("--p", Math.min(1, Math.max(0, ms / (st.opts.time * 1000))));
  if (x !== lastSec && lastSec != null && x <= 5) sfx(x === 0 ? "timeup" : x % 2 ? "tick" : "tock");
  lastSec = x;
  if (ms < 250 && plays() && (mine.n == null || mine.edit) && $("#n")) { const n = E.read($("#n").value, q()); if (n != null) send(n); } // le temps est écoulé : on envoie ce qui est écrit
}

// ---------- fenêtres ----------
let askedFor = null;
function question(t, text, yes) { // une question du jeu, à la place des fenêtres grises du navigateur
  $("#ask").innerHTML = fr(`<h2>${t}</h2><p>${text}</p><div class="row"><button class="btn ghost" data-do="no">Annuler</button><button class="btn" data-do="yes">${yes}</button></div>`);
  $("#ask").showModal(); return new Promise((r) => (askedFor = r));
}
const reply = (v) => { const f = askedFor; askedFor = null; if ($("#ask").open) $("#ask").close(); f && f(v); };
$("#ask").addEventListener("close", () => reply(false));
function dialog(h) { $("#dlg-in").innerHTML = fr(h); if (!$("#dlg").open) $("#dlg").showModal(); $("#dlg").scrollTop = 0; }

let page = 0;
function rules(k = 0) {
  const bub = (t, c = "") => `<b class="bub ${c}">${t}</b>`;
  const duo = st && (st.phase === "lobby" ? E.here(st, online).length === 2 : st.duo); // à deux, ce ne sont pas les mêmes règles
  const pages = [
    ["Que pense Johnny ?", `<div class="demo">${head(6, { center: `<text x="172" y="232" text-anchor="middle" class="qm">?</text>` })}</div>`,
      duo ? "Chacun son tour, on tire une question dont la réponse est <b>un nombre</b>. Si c'est à Johnny, Johnny écrit en secret sa réponse la plus sincère." : "On tire quelqu'un au sort, et une question dont la réponse est <b>un nombre</b>. Johnny écrit en secret sa réponse la plus sincère."],
    ["Pas la bonne réponse", `<div class="demo two"><div>${head(1)}${bub("20 000 francs ?")}</div><div>${head(6)}${bub("31 000 francs", "dark")}</div></div>`,
      (duo ? "L'autre écrit" : "Tous les autres écrivent") + " <b>le nombre que Johnny va répondre</b>. Tu connais la vraie réponse ? Alors devine de combien Johnny va se tromper."],
    duo ? ["À deux, un seul score", `<div class="demo"><table><tr><th>L'écart</th><th>Points</th></tr><tr><td>Dans le mille</td><td>3</td></tr><tr><td>Tout près</td><td>2</td></tr><tr><td>Pas si loin</td><td>1</td></tr></table></div>`,
      "Vous jouez <b>ensemble</b>, quatre fois chacun. À la dernière question, sans vous parler, écrivez <b>le même nombre</b> : ça compte double."]
    : ["Le plus proche marque", `<div class="demo"><table><tr><th>Joueurs</th><th>1er</th><th>2e</th><th>3e</th></tr><tr><td>3 ou 4</td><td>3</td><td></td><td></td></tr><tr><td>5 ou 6</td><td>3</td><td>2</td><td></td></tr><tr><td>7 à 12</td><td>3</td><td>2</td><td>1</td></tr></table></div>`,
      "À égalité, mêmes points. La dernière question demande ce que pense <b>tout le monde</b> : visez le milieu de toutes les réponses, ça compte double."],
  ];
  page = Math.max(0, Math.min(pages.length - 1, k)); const [t, d, x] = pages[page], last = page === pages.length - 1;
  dialog(`<div class="pg">${d}<h2>${t}</h2><p>${x}</p></div>${last ? `<details><summary>Les petits détails</summary><p><b>Une question te gêne ?</b> Quand c'est ton tour, tu peux en changer une fois.</p>${duo ? `<p><b>Tout près, c'est combien ?</b> 100 et 110, c'est dans le mille. 100 et 130, tout près. 100 et 190, pas si loin. Pour une année : 1 an, 5 ans ou 12 ans d'écart.</p>` : `<p><b>À 2 ?</b> Vous jouez ensemble, pour un seul score. Plus vos deux nombres sont proches, plus vous marquez.</p><p><b>Combien de tours ?</b> À 3, chacun passe trois fois. De 4 à 6, deux fois. À partir de 7, une fois.</p>`}<p><b>Nombres géants :</b> pour le Big Bang ou les baguettes mangées en France, on compare en nombre de fois : 10 fois trop ou 10 fois trop peu, c'est pareil.</p>${duo ? "" : "<p><b>Égalité à la fin :</b> une question de plus pour départager.</p>"}</details>` : ""}
  <div class="dots" aria-label="Page ${page + 1} sur ${pages.length}">${pages.map((_, i) => `<i class="${i === page ? "on" : ""}"></i>`).join("")}</div>
  <div class="row">${page ? `<button class="btn ghost" data-page="${page - 1}">Retour</button>` : `<button class="btn ghost" data-do="close">Fermer</button>`}${last ? `<button class="btn" data-do="close">C'est compris</button>` : `<button class="btn" data-page="${page + 1}">Suivant</button>`}</div>`);
}
function menu() {
  dialog(`<h2>Partie ${esc(code)}</h2><button class="btn" data-do="close">Reprendre</button>${TELE ? "" : `<button class="btn ghost" data-do="share">Inviter</button>`}<button class="btn ghost" data-do="rules">Règles</button>
  <button class="btn ghost" data-do="mute">${isMuted() ? "Remettre le son" : "Couper le son"}</button>${TELE ? `<button class="btn ghost" data-do="music">${isMusic() ? "Couper la musique" : "Remettre la musique"}</button>` : hasTv() ? "" : `<button class="btn ghost" data-do="tvhelp">Ajouter une télé ou une tablette</button>`}
  ${isBoss() && st.phase !== "lobby" ? `<button class="btn ghost" data-do="lobby">Arrêter et revenir au salon</button>` : ""}<button class="btn ghost" data-do="quit">Quitter la partie</button>`);
}
const TVGAIN = "<b>C'est facultatif : le jeu est le même sans.</b> Avec, tout le monde suit la question, les réponses et les scores en grand, et c'est elle qui fait les sons et la musique.";
function tvhome() {
  dialog(`<h2>Une télé ou une tablette ?</h2><p>${TVGAIN}</p><p>Il faut quand même un téléphone par joueur. Crée d'abord la partie sur le tien. Puis, sur la télé, ouvre <b class="addr">${esc(tvAddress())}</b> et tape le code.</p>
  <button class="btn" data-do="close">Compris</button><a class="btn ghost" href="?${query({ local: LOCAL && "tele", tele: true })}">Cet appareil sera le grand écran</a>`);
}
function tvhelp() {
  dialog(`<h2>Sur grand écran</h2><p>${TVGAIN}</p><ol><li>Sur la télé ou la tablette, ouvre le navigateur à l'adresse <b class="addr">${esc(tvAddress())}</b></li><li>Tape le code <b>${esc(code)}</b>.</li></ol>
  <button class="btn" data-do="close">Compris</button><button class="btn ghost" data-do="betv">Cet appareil sera le grand écran</button>`);
}
async function share() {
  const url = link(code);
  try {
    if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ title: "Médium", text: `Viens jouer à Médium ! Code : ${code}`, url });
    else { await navigator.clipboard.writeText(url); toast("Lien copié. Envoie-le aux autres."); }
  } catch (e) { if (e.name !== "AbortError") dialog(`<h2>Le lien de la partie</h2><input readonly value="${esc(url)}" aria-label="Lien de la partie"><button class="btn" data-do="close">Fermer</button>`); }
}

// ---------- clics ----------
const DO = {
  rules: () => rules(0), menu, tvhome, tvhelp, share, quit,
  full: () => { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => {}); },
  close: () => $("#dlg").close(), yes: () => reply(true), no: () => reply(false),
  mute: () => { setMuted(!isMuted()); menu(); }, music: () => { setMusic(!isMusic()); menu(); },
  betv: async () => { store.set(ROOM, null); try { await Promise.race([net.leave(code), new Promise((r) => setTimeout(r, 1500))]); } catch {} location.href = link(code, { local: LOCAL && "tele", tele: true }); },
  face: () => { play("tap"); act("face"); }, bots: () => act("bots"), nobots: () => act("nobots"),
  start: () => act("start"), again: () => act(E.startProblem(st, online) ? "lobby" : "start"),
  lobby: async () => { if (st.phase === "end" || (await question("Arrêter la partie ?", "Tout le monde revient au salon.", "Arrêter"))) { if ($("#dlg").open) $("#dlg").close(); act("lobby"); } },
  edit: () => { mine.edit = true; render(); const i = $("#n"); if (i) { i.focus(); i.select(); } },
  zeros: () => { const i = $("#n"); if (!E.read(i.value, q())) return i.focus(); i.value = pretty(i.value.replace(/,.*/, "") + "000"); i.focus(); i.dispatchEvent(new Event("input", { bubbles: true })); },
  swap: () => move("swap"), skip: () => move("skip"), next: () => { if (!pending) move("next"); },
};
document.addEventListener("click", (e) => {
  unlock(); $("#wake").hidden = true;
  if (e.target === $("#dlg")) return $("#dlg").close();
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) DO[d.do]();
  else if (d.page) { play("tap"); rules(+d.page); }
  else if (d.piment) act("opts", { piment: d.piment === "true" });
  else if (d.time) act("opts", { time: +d.time });
});
document.addEventListener("keydown", (e) => { // télécommande : les flèches passent d'un bouton à l'autre
  const dir = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!TELE || !dir || document.activeElement.tagName === "INPUT") return;
  const all = [...($("#dlg").open ? $("#dlg") : document).querySelectorAll("button,summary,a[href]")].filter((x) => x.offsetParent && !x.disabled), i = all.indexOf(document.activeElement);
  const to = i < 0 ? $("#g-bar button") || all[0] : all[(i + dir + all.length) % all.length]; if (to) { e.preventDefault(); to.focus(); }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "home-form") enter(false);
  if (e.target.id === "ans") { const n = E.read($("#n").value, q()); if (n == null) { $("#n").focus(); toast(q().u === "sur 100" && $("#n").value ? "Un nombre de 0 à 100." : "Écris un nombre."); } else send(n); }
});
$("#btn-create").onclick = () => enter(true);

// iPhone : le clavier recouvre la page sans la rétrécir. On serre le jeu dans la partie encore visible, pour garder la question sous les yeux.
const vv = window.visualViewport;
function squeeze() {
  const kb = !TELE && document.body.dataset.screen === "game" && document.activeElement.tagName === "INPUT" && vv.scale < 1.05 && (vv.height < document.documentElement.clientHeight - 120 || innerHeight < 460);
  document.body.classList.toggle("kb", kb);
  if (kb) { document.body.style.setProperty("--vh", vv.height + "px"); document.body.style.setProperty("--vt", vv.offsetTop + "px"); }
}
if (vv) for (const e of ["resize", "scroll"]) vv.addEventListener(e, squeeze);
document.addEventListener("focusout", () => setTimeout(() => vv && squeeze(), 60));

// ---------- démarrage ----------
let hh = Math.floor(Math.random() * COUNT); const homeHead = () => { $("#home-head").innerHTML = head(hh++ % COUNT); };
homeHead(); setInterval(() => { if (document.body.dataset.screen === "home" && !document.hidden) homeHead(); }, 2600);
$("#in-name").value = store.get("name") || "";
const invite = (params.get("r") || "").toUpperCase().slice(0, 4), valid = /^[A-Z]{4}$/.test(invite);
$("#in-code").value = invite || store.get(ROOM) || "";
document.body.classList.toggle("tv", TELE); document.body.classList.toggle("fast", FAST);
if (TELE) { $("#btn-tele").hidden = true; $("#btn-create").innerHTML = "Nouvelle partie sur cet écran<small>chacun joue ensuite sur son téléphone</small>"; $("#btn-join").textContent = "Afficher"; $("#home .lead").textContent = "Le grand écran montre la partie. Chacun joue sur son téléphone."; }
else if (valid) { document.body.classList.add("invited"); $("#home .lead").innerHTML = `On t'attend dans la partie <b>${invite}</b>.`; $("#btn-join").textContent = "Entrer dans la partie"; }
if (valid && (TELE || store.get("name"))) { enter(false); if (TELE) setTimeout(() => { $("#wake").hidden = isReady(); }, 1500); }
else connect().catch(() => {});
if ("serviceWorker" in navigator && !LOCAL && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
