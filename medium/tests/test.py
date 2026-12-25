"""Teste tout dans Chrome, sans toucher à Firebase. Captures dans tests/captures/.
Usage : python tests/test.py               (toutes les parties, trois à la fois)
        python tests/test.py moteur tele   (seulement celles-là : moteur, partie, duo, tele, telefin, reprise, bots, ecrans)"""
import functools, http.server, os, re, subprocess, sys, threading, time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "captures"; OUT.mkdir(exist_ok=True)
PARTS = ["telefin", "tele", "partie", "duo", "reprise", "bots", "ecrans", "moteur"]  # les plus longues d'abord

if len(sys.argv) != 2:  # chaque partie dans son propre processus, trois à la fois
    from concurrent.futures import ThreadPoolExecutor
    def one(n): r = subprocess.run([sys.executable, __file__, n], capture_output=True, encoding="utf-8", errors="replace"); return n, r.stdout + r.stderr, r.returncode
    t0 = time.time(); todo = sorted(sys.argv[1:] or PARTS, key=PARTS.index)
    with ThreadPoolExecutor(int(os.environ.get("ENSEMBLE", 3))) as pool: res = list(pool.map(one, todo))
    for n, txt, rc in res: print(f"[{'ok' if rc == 0 else 'ÉCHEC'}] {n}\n   " + "\n   ".join(txt.strip().splitlines()[-14:]))
    print(f"{sum(rc == 0 for *_, rc in res)} parties sur {len(res)} réussies en {time.time() - t0:.0f} s"); sys.exit(any(rc for *_, rc in res))

from playwright.sync_api import sync_playwright
PART, T0 = sys.argv[1], time.time()

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}
    def log_message(self, *a): pass
class Srv(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    def handle_error(self, *a): pass  # une page fermée en plein chargement
srv = Srv(("127.0.0.1", 0), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_port}/"
errors = []

def crash(k, e, tb):  # une panne courte à lire : la ligne du test, le message, les erreurs des pages
    while tb.tb_next and "test.py" in tb.tb_next.tb_frame.f_code.co_filename: tb = tb.tb_next
    print(f"ligne {tb.tb_lineno} : {str(e)[:600]}\nerreurs des pages : {errors}")
sys.excepthook = crash

ENGINE = r"""async () => {
  const E = await import('./js/engine.js'), bad = [], ok = (c, m) => { if (!c) bad.push(m); }, R = Math.random;
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`);
  // le barème : 3 ; 3-2 ; 3-2-1
  eq([3, 4, 5, 6, 7, 12].map((n) => E.points(n).join('')), ['3', '3', '32', '32', '321', '321'], 'barème'); eq([3, 4, 6, 7, 12].map(E.lapsFor), [3, 2, 2, 1, 1], 'passages');
  const rk = (q, t, l, p) => E.rank(q, t, l.map((n, i) => ['abcdefgh'[i], n]), p).map((x) => x.u + x.k + x.p).join(' ');
  eq(rk({}, 100, [90, 150, 105], [3, 2, 1]), 'c03 a12 b21', 'classement'); eq(rk({}, 100, [90, 110, 150, 300], [3, 2, 1]), 'a03 b03 c21 d30', 'égalité au premier rang');
  eq(rk({}, 100, [100, 90, 110, 150], [3, 2, 1]), 'a03 b12 c12 d30', 'égalité au deuxième rang'); eq(rk({}, 100, [101, 5], [3]), 'a03 b10', 'à trois');
  eq(rk({ r: true }, 1e6, [1e3, 1e8], [3]), 'b03 a10', 'nombres géants : en nombre de fois'); eq(rk({ r: true }, 1000, [100, 10000], [3]), 'a03 b03', '10 fois trop ou trop peu : pareil');
  eq([E.middle({}, [1, 5, 1000]), E.middle({}, [1, 5, 7, 1000]), E.middle({ r: true }, [10, 1000]), E.middle({ y: true }, [1950, 1961])], [5, 6, 100, 1956], 'milieu');
  // ce que l'on tape, ce que l'on lit
  for (const [t, n] of [['12', 12], ['1 200', 1200], ['1.200', 1200], ['1.200.000', 1200000], ['1,5', 1.5], ['1.5', 1.5], ['77\u202f000\u202f000', 77e6], ['0', 0], ['', null], ['abc', null], ['-4', null], ['1e5', null]]) eq(E.read(t, {}), n, 'lecture de ' + t);
  eq([E.read('120', { u: 'sur 100' }), E.read('100', { u: 'sur 100' }), E.read('20000', { y: true })], [null, 100, null], 'limites');
  const show = (n, u, o) => E.show(n, { u, ...o }).replace(/[\u00a0\u202f]/g, ' ');
  eq([show(1, 'ans'), show(77e6, 'habitants'), show(1500, '€'), show(2e6, '€'), show(1987, '', { y: true }), show(1.5, 'mètres'), show(1e6, 'œufs'), show(38, 'sur 100')], ['1 an', '77 millions d\'habitants', '1 500 €', "2 millions d'euros", '1987', '1,5 mètre', "1 million d'œufs", '38 sur 100'], 'affichage');
  for (const n of [0, 7, 1.5, 123456789, 1e21, 6e24]) eq(E.unseal(E.seal(n)), n, 'réponse cachée ' + n);
  // les questions
  const marks = E.ALL.map((q) => E.mark(q.t)); ok(new Set(marks).size === marks.length, 'même marque : ' + E.ALL.filter((q, i) => marks.indexOf(marks[i]) !== i).map((q) => q.t).join(' | '));
  for (const q of E.ALL) {
    const el = E.phrase(q, 'Maxime'), about = q.kind === 'autre';
    ok(/\?$/.test(el) && !/[{}|~]/.test(el), 'phrase mal formée : ' + q.t); ok(about === /\bMaxime\b/.test(el), 'prénom : ' + q.t); ok(!/(?<!\p{L})(tu|ton|ta|tes|toi)(?!\p{L})/iu.test(el), 'tutoiement : ' + q.t);
    ok(!about || (!q.x && !/(?<!\p{L})(de|que) N\b/u.test(q.t) && !/(?<!\p{L})(il|elle|lui)(?!\p{L})/iu.test(q.t.replace(/faut-il/g, ''))), 'question sur un joueur : ' + q.t); ok(q.kind !== 'vrai' || Number.isFinite(q.v), 'vraie réponse : ' + q.t); // on ne sait pas si c'est il ou elle, ni si le prénom commence par une voyelle
    ok(el.length <= 130, 'trop longue : ' + el); ok(Number.isFinite(q.about) && q.about >= 0, 'réponse : ' + q.t); ok(q.u !== 'sur 100' || q.about <= 100, 'sur 100 : ' + q.t); ok(!q.y || (q.about > 0 && q.about < 2100), 'année : ' + q.t);
    ok(!/enterre|enterrement|cercueil|cancer|h[oô]pital|cimeti|ton t[ée]l[ée]phone|tes contacts/i.test(el), 'sujet écarté : ' + q.t); ok(!/p[èe]re no[ëe]l/i.test(el) || !/exist/i.test(el + q.note), 'Père Noël : ' + q.t);
  }
  // 800 parties complètes, de 3 à 12, avec des oublis, des départs, des arrivées et des changements de question
  const stat = { parties: 0, questions: 0, départages: 0, 'questions changées': 0, 'jamais répondu': 0, 'sur un joueur': 0 }, first = {};
  for (let n = 0; n < 800; n++) {
    const N = 3 + (n % 10), ids = 'abcdefghijkl'.slice(0, N).split(''), on = new Set(ids), wild = n % 4 === 0, st = E.newRoom();
    const env = { boss: (u) => u === 'a' || u === 'tv', tv: (u) => u === 'tv', now: 1000, intro: 3400, rand: R, online: (u) => on.has(u) }, go = (u, a) => E.apply(st, env, u, { rid: st.rid, ...a });
    ids.forEach((u) => go(u, { t: 'hi' })); go('tv', { t: 'hi' }); ok(!st.seats.includes('tv'), 'la télé est assise'); ok(new Set(ids.map((u) => st.face[u])).size === N, 'deux têtes pareilles');
    ok(!go('b', { t: 'opts', time: 60 }) && !go('b', { t: 'start' }), 'réglage ou lancement par un autre'); if (n % 5 === 0) go('a', { t: 'opts', piment: true });
    ok(go('a', { t: 'start' }), 'lancement'); const laps = E.lapsFor(N), asked = [], order = []; let k = 0, guests = 0, pts = 0; stat.parties++;
    while (st.phase !== 'end' && k++ < 400) {
      ok(st.phase === 'play', 'phase ' + st.phase); stat.questions++; if (st.kind === 'tie') stat.départages++; asked.push(E.mark(st.q.t)); ok(st.opts.piment || !st.q.x, 'piment non demandé'); ok(st.q.kind === 'autre' ? st.kind === 'turn' && st.guess.includes(st.about) && st.about !== st.esprit : st.about === null, 'de qui parle la question'); if (st.q.kind === 'autre') stat['sur un joueur']++;
      ok(!st.guess.includes(st.esprit) && new Set(st.guess).size === st.guess.length, 'qui devine'); if (st.kind === 'turn') order.push(st.esprit); if (st.kind === 'all') ok(st.esprit === null && st.guess.length >= 2, 'dernière question');
      if (st.kind === 'turn' && !wild) eq([st.no, st.total], [order.length, N * laps + 1], 'numéro de question');
      if (R() < 0.1 && st.kind === 'turn') { const g = st.guess[0], t = st.q.t; go(g, { t: 'answer', n: '5' }); ok(!go(g, { t: 'swap' }), 'question changée par un autre'); ok(go(st.esprit, { t: 'swap' }) && st.q.t !== t && !Object.keys(st.sealed).length, 'question changée'); ok(!go(st.esprit, { t: 'swap' }), 'changée deux fois'); stat['questions changées']++; }
      if (wild && R() < 0.1 && on.size > 3) on.delete([...on].filter((u) => u !== 'a')[0]); if (wild && R() < 0.08 && !guests) { guests = 1; on.add('z'); go('z', { t: 'hi' }); }
      const old = st.rid, last = E.answerers(st).filter((u) => on.has(u)), S = JSON.stringify(st.pts); ok(!E.apply(st, env, last[0], { t: 'answer', rid: old - 1, n: '3' }), 'réponse à une vieille question');
      const lazy = wild && R() < 0.25 ? (R() < 0.4 ? st.esprit || last[0] : last.at(-1)) : null, forfeit = lazy && lazy === st.esprit;
      for (const u of last) if (u !== lazy && st.phase === 'play' && st.rid === old) { ok(!go(u, { t: 'answer', n: 'bof' }), 'réponse vide'); ok(go(u, { t: 'answer', n: String(st.q.y ? 1900 + Math.floor(R() * 120) : Math.floor(R() * 40)) }), 'réponse'); }
      let guard = 0; while (st.phase === 'play' && st.rid === old && guard++ < 6) { env.now = Math.max(env.now, st.deadline) + E.GRACE_MS + 1; ok(E.tick(st, env), 'question bloquée'); }
      if (st.phase === 'end') break; if (st.rid !== old) { stat['jamais répondu']++; const S0 = JSON.parse(S); ok(Object.entries(st.pts).every(([u, p]) => p === (S0[u] || 0)), 'points sur une question passée'); continue; }
      ok(st.phase === 'reveal', 'révélation'); const g = st.res.list, prize = st.kind === 'tie' ? [1] : E.points(E.answerers(st).length).map((p) => p * (st.kind === 'all' ? 2 : 1));
      ok(g.every((x, i) => !i || E.dist(st.q, g[i - 1].n, st.res.target) <= E.dist(st.q, x.n, st.res.target) + 1e-9), 'ordre'); ok(g.every((x) => x.p === (prize[x.k] || 0)), 'points donnés'); ok(!g.length || g[0].p === prize[0], 'le plus proche marque'); if (st.esprit) ok(!g.some((x) => x.u === st.esprit), 'la personne sur la sellette marque');
      pts += g.reduce((s, x) => s + x.p, 0); eq(Object.values(st.pts).reduce((x, y) => x + y, 0), pts, 'total des points');
      ok(!go('b', { t: 'next' }) || st.kind !== 'turn' || order.at(-1) === 'b', 'suite par un autre'); if (st.phase === 'reveal') ok(go('a', { t: 'next' }), 'suite'); env.now += 5000;
    }
    ok(st.phase === 'end', 'partie sans fin'); if (st.phase !== 'end') continue; ok(new Set(asked).size === asked.length, 'question déjà posée');
    if (!wild) { ok(ids.every((u) => order.filter((x) => x === u).length === laps), 'chacun son tour ' + order.join('')); ok(order.every((u, i) => i % N < 1 || !order.slice(i - (i % N), i).includes(u)), 'repasse avant tout le monde'); ok(order.every((u, i) => !i || u !== order[i - 1]), 'deux fois de suite'); first[order[0]] = 1; }
    const top = Math.max(...Object.values(st.pts)); ok(st.win.length && st.win.every((u) => st.pts[u] === top), 'gagnant'); ok(Array.isArray(E.awards(st)), 'prix'); ok(JSON.stringify(st).length < 30000, 'état trop lourd : ' + JSON.stringify(st).length);
    const u0 = st.used; ok(go('a', { t: 'start' }) && st.gid === 2 && st.used.startsWith(u0.slice(-1200).slice(0, 30)) | 1 && Object.values(st.pts).every((p) => !p), 'revanche');
  }
  { // à deux : l'écart, puis 200 parties entières
    const n = (a, b, q = {}) => E.near(q, a, b);
    eq([n(100, 100), n(100, 109), n(100, 130), n(100, 190), n(100, 250), n(0, 0), n(3, 4), n(0, 1), n(1, 3)], [3, 3, 2, 1, 0, 3, 2, 2, 0], 'écart à deux'); eq([n(1960, 1961, { y: true }), n(1960, 1965, { y: true }), n(1960, 1972, { y: true }), n(1960, 1980, { y: true })], [3, 2, 1, 0], 'écart, années');
    eq([n(50, 53, { u: 'sur 100' }), n(50, 60, { u: 'sur 100' }), n(50, 70, { u: 'sur 100' }), n(50, 80, { u: 'sur 100' })], [3, 2, 1, 0], 'écart, sur 100'); eq([n(1e6, 1.4e6, { r: true }), n(1e6, 3e6, { r: true }), n(1e6, 9e6, { r: true }), n(1e6, 2e7, { r: true })], [3, 2, 1, 0], 'écart, nombres géants');
    for (const [a, b] of [[7, 90], [0, 4], [1, 2]]) eq(n(a, b), n(b, a), 'écart dans les deux sens');
    let sum = 0;
    for (let k = 0; k < 200; k++) {
      const st = E.newRoom(), env = { boss: (u) => u === 'a', tv: () => false, now: 1000, intro: 0, rand: R, online: () => true }, go = (u, a) => E.apply(st, env, u, { rid: st.rid, ...a }), turns = { a: 0, b: 0 };
      go('a', { t: 'hi' }); eq(E.startProblem(st, env.online), 'Il faut au moins 2 joueurs', 'seul'); ok(!go('a', { t: 'start' }), 'lancée seul'); go('b', { t: 'hi' }); go('a', { t: 'start' }); ok(st.duo, 'duo'); eq(st.total, 9, 'questions à deux'); let i = 0, pts = 0, before = null;
      while (st.phase !== 'end' && i++ < 30) {
        if (i === 4) go('c', { t: 'hi' }); ok(!E.answerers(st).includes('c') && !('c' in st.pts), 'un troisième entre dans un duo');
        ok(st.kind === (i === 9 ? 'all' : 'turn'), 'genre à deux ' + st.kind); if (st.kind === 'turn') { turns[st.esprit]++; ok(i % 2 || st.esprit !== before, 'chacun son tour à deux'); before = st.esprit; } if (st.about) ok(st.about === st.guess[0], 'question sur l\'autre');
        const x = st.q.about, y = R() < 0.3 ? x : Math.round(st.q.y ? x + 20 * (R() - 0.5) : Math.min(x * (0.6 + R()), 100)); go('a', { t: 'answer', n: String(x) }); go('b', { t: 'answer', n: String(y) });
        ok(st.phase === 'reveal' && st.res.gain === E.near(st.q, x, y) * (st.kind === 'all' ? 2 : 1), 'points à deux'); pts += st.res.gain; eq(st.pts, { a: pts, b: pts }, 'un seul score'); ok(st.res.list.every((z) => !z.p), 'points de l\'un sans l\'autre'); ok(go(i % 2 ? 'a' : 'b', { t: 'next' }), 'suite à deux');
      }
      eq([i, turns], [9, { a: 4, b: 4 }], 'partie à deux'); ok(pts <= E.DUO_MAX && !Object.keys(st.wins).length, 'fin à deux'); sum += pts; go('a', { t: 'start' }); ok(!st.duo && st.total === 10, 'à trois, le vrai jeu revient');
    }
    stat['score moyen à deux'] = Math.round(sum / 200);
  }
  { // les questions de Noël restent à Noël
    eq(['2026-11-30', '2026-12-01', '2026-12-25', '2027-01-06', '2027-01-07', '2027-07-14'].map((d) => E.isNoel(+new Date(d + 'T12:00'))), [false, true, true, true, false, false], 'saison de Noël');
    const st = E.newRoom(); for (let i = 0; i < 600; i++) ok(E.drawQuestion(st, R, { noel: false }).theme !== 'noel', 'question de Noël en juillet');
  }
  { // en jouant 20 parties de suite avec le même groupe : combien de questions avant une redite, et le mélange des genres
    const st = E.newRoom(), genres = {}, th = {}; let redite = 0; const seen = new Set();
    for (let i = 0; i < 400; i++) { const last = (st.recent || []).at(-1), q = E.drawQuestion(st, R); if (!redite && seen.has(q.t)) redite = i; seen.add(q.t); genres[q.kind] = (genres[q.kind] || 0) + 1; th[q.theme] = (th[q.theme] || 0) + 1; if (i < 200) ok(!last || (last.theme !== q.theme && (last.kind === 'vrai' || q.kind === 'vrai')), 'même thème, ou deux questions sans vraie réponse de suite'); if (i === 199) stat['part de concret'] = Math.round(genres.vrai / 2); }
    ok(stat['part de concret'] >= 60 && stat['part de concret'] <= 82, 'mélange : ' + stat['part de concret']);
    ok(!redite || redite > 230, 'redite trop tôt : ' + redite); stat['questions avant une redite'] = redite || 'plus de 400'; stat.genres = genres; ok(Object.keys(first).length > 8, 'le premier sur la sellette est toujours le même');
  }
  // les sons : tous audibles, aucun saturé
  const A = await import('./js/sound.js'), son = {};
  const peak = async (sec, f) => { const c = new OfflineAudioContext(1, 44100 * sec, 44100); A.build(c); f(); const d = (await c.startRendering()).getChannelData(0); let m = 0; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > m) m = Math.abs(d[i]); return +m.toFixed(2); };
  for (const n of A.SOUNDS) { const m = (son[n] = await peak(3, () => A.play(n, 2))); ok(m > 0.04 && m < 0.98, `son ${n} : ${m}`); }
  if (A.scoreBar) { son.musique = await peak(9, () => { for (let i = 0; i < 4; i++) A.scoreBar(8 + i, i * 2.14); }); ok(son.musique > 0.05 && son.musique < 0.98, 'musique ' + son.musique); }
  return { bad: [...new Set(bad)].slice(0, 14), questions: E.ALL.length, stat, son };
}"""

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")
    def ctx(w=375, h=667, k=2): return br.new_context(viewport={"width": w, "height": h}, device_scale_factor=k, has_touch=True)
    def player(n, room=None, context=None, more=""):
        pg = context.new_page(); pg.set_default_timeout(12000)
        pg.on("pageerror", lambda e: errors.append(f"{n}: {e}"))
        pg.on("console", lambda m: errors.append(f"{n}: {m.text}") if m.type == "error" else None)
        pg.goto(URL + f"?local={n}{more}" + (f"&r={room}" if room else "")); return pg
    def create(n, context, more=""): pg = player(n, None, context, more); assert "par joueur" in pg.inner_text("#btn-create"); pg.fill("#in-name", n); pg.click("#btn-create"); pg.wait_for_selector("#lobby:not([hidden])"); return pg, pg.inner_text("#lobby-code")
    def join(n, room, context, more=""): pg = player(n, room, context, more); pg.fill("#in-name", n); pg.click("#btn-join"); pg.wait_for_selector("#lobby:not([hidden]), #game:not([hidden])"); return pg
    def table(ns, more="&rapide", c=None):
        c = c or ctx(); a, code = create(ns[0], c, more); P = {ns[0]: a, **{n: join(n, code, c, more) for n in ns[1:]}}
        for q in P.values(): q.wait_for_function(f"document.querySelectorAll('#players li').length === {len(ns)}")
        return c, code, P
    def shot(pg, n): pg.wait_for_timeout(250); pg.screenshot(path=str(OUT / f"{n}.png"))
    def fits(pg, what): assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{what} déborde en largeur : " + str(pg.evaluate("[...document.querySelectorAll('main:not([hidden]) *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.outerHTML.slice(0, 90))"))
    def inview(pg, sel, what):
        r = pg.locator(sel).first.bounding_box(); v = pg.viewport_size; assert r and r["y"] >= -1 and r["y"] + r["height"] <= v["height"] + 1, f"{what} hors de l'écran : {r} dans {v}"
    def state(pg, code): return pg.evaluate("c => JSON.parse(localStorage.getItem(`md-test:${c}/state`))", code)
    def who(P, u): return next(n for n in P if "local-" + re.sub(r"[^A-Za-z0-9_]", "_", n) == u)
    def write(pg, v): pg.wait_for_selector("#n"); pg.fill("#n", str(v)); pg.click("#ans .btn"); pg.wait_for_selector(".sent, .phone-r")
    def quick(pg, v): pg.wait_for_selector("#n", state="attached"); pg.evaluate("v => { const i = document.querySelector('#n'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#ans').requestSubmit(); }", str(v))  # sans la souris, qui attend une image par onglet caché
    def wait(P, phase, rid=None): [q.wait_for_function("([p, r]) => document.body.dataset.phase === p || document.body.dataset.phase === 'end'", arg=[phase, rid]) for q in P.values()]
    def turn(P, code, vals=None, target=100):  # une question entière : tout le monde répond ; renvoie l'état après la révélation
        any_ = next(iter(P.values())); any_.wait_for_function("document.body.dataset.phase === 'play'"); s = state(any_, code)
        ids = ([s["esprit"]] if s["esprit"] else []) + s["guess"]; y = s["q"].get("y")
        for i, u in enumerate(ids): quick(P[who(P, u)], (1900 + i if y else target if i == 0 else (vals or [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99])[i - 1]))
        any_.wait_for_function("document.body.dataset.phase === 'reveal'"); return state(any_, code)
    def nxt(boss, code): r = state(boss, code)["rid"]; boss.click("[data-do=next]"); boss.wait_for_function("([c, r]) => { const s = JSON.parse(localStorage.getItem(`md-test:${c}/state`)); return s.rid !== r || s.phase === 'end'; }", arg=[code, r]); boss.wait_for_function("['play', 'end'].includes(document.body.dataset.phase)")

    FIT = """() => { const out = [], box = (e) => e.getBoundingClientRect(), H = innerHeight, bar = document.querySelector('#g-bar button'), top = box(document.querySelector('#g-top')).bottom, low = bar ? box(bar).top : H;
      for (const e of document.querySelectorAll('#g-main .q, #g-main .who, #g-main .tip, #g-main .ticks li span, #g-main .answers li, #g-main .truth, #g-main .thought, #g-main .board li, #g-main .podium li, #g-main .prizes li, #g-main .end h2')) { const r = box(e); if (r.width && (r.top < top - 3 || r.bottom > low + 2 || r.left < -1 || r.right > innerWidth + 1)) out.push(e.className + ' ' + e.textContent.slice(0, 30) + ' ' + [r.top, r.bottom, top, low].map(Math.round)); }
      for (const e of document.querySelectorAll('.answers .nm, .answers b, .podium span, .podium b')) { const r = box(e), l = box(e.closest('li')); if (r.width && (r.top < l.top - 3 || r.bottom > l.bottom + 3)) out.push('coupé dans sa ligne : ' + e.textContent + ' ' + [r.top, r.bottom, l.top, l.bottom].map(Math.round)); }
      const m = document.querySelector('.board'), t = document.querySelector('.thought'); if (m && t && box(t).bottom > box(m).top + 1) out.push('la bulle touche les scores'); return out; }"""
    sizes = [("hd", 1280, 720), ("vieille", 960, 540), ("tablette", 1180, 820), ("ipad", 1024, 768), ("grand", 1920, 1080)]

    if PART == "moteur":
        a = ctx().new_page(); a.goto(URL + "?local=Moteur"); r = a.evaluate(ENGINE)
        for k in ("questions", "stat", "son"): print(k, ":", r[k])
        assert not r["bad"], r["bad"]

    if PART == "partie":
        c, code, P = table(["Alice", "Bruno", "Chloé"], ""); a, b = P["Alice"], P["Bruno"]; shot(a, "2-salon"); fits(a, "salon"); assert b.locator("[data-do=start]").count() == 0 and "Alice" in b.inner_text("#lobby-foot")
        assert "10 questions" in a.inner_text(".note"); f = state(a, code)["face"]["local-Bruno"]; b.click("[data-do=face]"); b.wait_for_function("([c, f]) => JSON.parse(localStorage.getItem(`md-test:${c}/state`)).face['local-Bruno'] !== f", arg=[code, f])
        a.click("#opts summary"); a.click("[data-time='45']"); a.wait_for_selector("[data-time='45'][aria-pressed=true]"); assert a.locator("#opts details[open]").count(), "les réglages se referment tout seuls"; shot(a, "2-reglages"); a.click("[data-time='30']"); a.wait_for_selector("[data-time='30'][aria-pressed=true]")
        a.click("[data-do=start]"); a.wait_for_selector("#intro.land"); s = state(a, code); e, g = P[who(P, s["esprit"])], [P[who(P, u)] for u in s["guess"]]; e.wait_for_timeout(700); shot(e, "3-tirage-moi"); shot(g[0], "3-tirage"); [q.wait_for_selector("#intro", state="hidden") for q in P.values()]
        assert e.locator("body[data-role=esprit] .phone-q").count() and "C'est toi" in e.inner_text(".who"); assert who(P, s["esprit"]) in g[0].inner_text(".who"); inview(g[0], "#ans .btn", "Envoyer"); shot(e, "4-esprit"); shot(g[0], "4-medium"); assert g[0].locator("[data-do=swap]").count() == 0
        q0 = s["q"]["t"]; e.click("[data-do=swap]"); e.wait_for_function("([c, q]) => JSON.parse(localStorage.getItem(`md-test:${c}/state`)).q.t !== q", arg=[code, q0]); e.wait_for_selector("[data-do=swap]", state="detached"); g[0].wait_for_selector("#toast:not([hidden])"); assert "changé" in g[0].inner_text("#toast"); print("question changée par la personne concernée : ok")
        g[0].click("#ans .btn"); assert not state(a, code)["sealed"], "une case vide est partie"
        y = state(a, code)["q"].get("y"); hund = state(a, code)["q"].get("u") == "sur 100"
        if not y and not hund: g[0].fill("#n", "77"); g[0].click("[data-do=zeros]"); g[0].click("[data-do=zeros]"); assert g[0].input_value("#n") == "77\u202f000\u202f000" and "77 millions" in g[0].inner_text("#w").replace("\u00a0", " "); shot(g[0], "4-millions")
        write(g[0], 40); g[0].wait_for_selector("[data-do=edit]"); shot(g[0], "5-envoye"); assert "40" in g[0].inner_text(".sent"); g[1].wait_for_timeout(300); assert "40" not in re.sub(r"\s", "", g[1].inner_text("#g-main")).replace(re.sub(r"\s", "", g[1].inner_text(".q")), ""), "une réponse est visible avant la révélation"
        g[0].click("[data-do=edit]"); write(g[0], 50); write(e, 60); write(g[1], 90); a.wait_for_function("document.body.dataset.rv === 'done'", timeout=20000); [q.wait_for_function("document.body.dataset.rv === 'done'") for q in P.values()]
        s = state(a, code); assert [x["n"] for x in s["res"]["list"]] == [50, 90] and [x["p"] for x in s["res"]["list"]] == [3, 0], s["res"]; assert "+3" in g[0].inner_text(".answers"); shot(g[0], "6-revele"); shot(e, "6-revele-esprit"); print("tirage, réponse corrigée, révélation, 3 points au plus proche : ok")
        o = next(q for q in P.values() if q is not a and q is not e) if a is not e else b; assert (o.locator("[data-do=next]").count() == 0) and "passe à la suite" in o.inner_text("#g-bar")
        for q in P.values(): q.goto(q.url + "&rapide"); q.wait_for_selector("#game:not([hidden])")
        print("trois pages rechargées en pleine partie : ok"); n = 1
        while True:
            nxt(a, code); s = state(a, code)
            if s["phase"] == "end": break
            s = turn(P, code); n += 1; prize = {"turn": 3, "all": 6, "tie": 1}[s["kind"]]; assert s["res"]["list"][0]["p"] == prize, (s["kind"], s["res"])
            if s["kind"] == "all": assert "×2" in a.inner_text("#g-top"); shot(a, "7-tout-le-monde")
            assert n < 16
        a.wait_for_selector(".end"); shot(a, "8-fin"); assert n >= 10 and len(s["log"]) == n, n; assert a.locator(".podium li").count() == 3; a.click(".end summary"); assert a.locator(".hist li").count() == n
        a.click("[data-do=again]"); a.wait_for_function("document.body.dataset.phase === 'play'"); s = state(a, code); assert s["gid"] == 2 and not any(s["pts"].values()); print(f"partie à 3 finie en {n} questions, revanche : ok")
        a.click("[data-do=menu]"); shot(a, "9-menu"); a.click("#dlg [data-do=lobby]"); a.wait_for_selector("#ask[open]"); a.click("[data-do=yes]"); [q.wait_for_selector("#lobby:not([hidden])") for q in P.values()]; print("arrêter et revenir au salon : ok")

    if PART == "duo":
        c, code, P = table(["Marie-Capucine", "Bob"], ""); a, b = P.values(); assert "À 2, vous jouez ensemble" in a.inner_text(".note") and "9 questions" in a.inner_text(".note"); shot(a, "30-duo-salon")
        a.click("#lobby [data-do=rules]"); [a.click(f"[data-page='{k}']") for k in (1, 2)]; assert "un seul score" in a.inner_text("#dlg").lower(); shot(a, "30-duo-regles"); a.click("#dlg summary"); assert "départager" not in a.inner_text("#dlg"); a.click("#dlg [data-do=close] >> nth=-1")
        a.click("[data-do=start]"); a.wait_for_selector("#intro.land"); s = state(a, code); e, g = P[who(P, s["esprit"])], P[who(P, s["guess"][0])]; n = who(P, s["guess"][0]); e.wait_for_timeout(600); assert n in e.inner_text("#intro p"); shot(e, "31-duo-tirage-moi"); [q.wait_for_selector("#intro", state="hidden") for q in P.values()]
        assert f"{n} cherche ton nombre" in e.inner_text(".tip"); shot(e, "31-duo-esprit"); shot(g, "31-duo-devine"); y = 1900 if s["q"].get("y") else 0; write(e, y + 50); write(g, y + 50); [q.wait_for_function("document.body.dataset.rv === 'done'", timeout=20000) for q in P.values()]
        assert "+3" in g.inner_text(".gain") and "Dans le mille" in g.inner_text(".gain") and "3" in e.inner_text(".board"); shot(g, "32-duo-revele"); assert g.locator("[data-do=next]").count() and e.locator("[data-do=next]").count(), "à deux, chacun peut passer à la suite"
        for w, h in ((320, 568), (360, 640), (412, 915)): g.set_viewport_size({"width": w, "height": h}); fits(g, f"révélation à deux {w}"); shot(g, f"32-duo-revele-{w}"); b_ = g.evaluate(FIT) if h > 600 else []; assert not b_, b_
        g.set_viewport_size({"width": 375, "height": 667}); [(q.goto(q.url + "&rapide"), q.wait_for_selector("#game:not([hidden])")) for q in P.values()]; k = 1; close = [50, 60, 90, 99, 50, 51, 20]
        while True:
            nxt(a, code); s = state(a, code)
            if s["phase"] == "end": break
            if s["kind"] == "all": assert "même nombre" in a.inner_text(".who") and "Bob" in a.inner_text(".tip"); shot(a, "33-duo-derniere"); quick(a, 1950 if s["q"].get("y") else 40); quick(b, 1950 if s["q"].get("y") else 40); a.wait_for_function("document.body.dataset.phase === 'reveal'"); s = state(a, code); assert s["res"]["gain"] == 6; assert "Pareil" in a.inner_text(".thought"); shot(a, "33-duo-pareil")
            else: s = turn(P, code, [close[k % 7]], 50)
            k += 1; assert k < 12
        assert k == 9, k; a.wait_for_selector(".duo-end"); sc = list(s["pts"].values())[0]; assert f"{sc} points sur 30" in a.inner_text("h2"), a.inner_text(".end"); assert not a.locator(".podium").count(); shot(a, "34-duo-fin"); [a.set_viewport_size({"width": w, "height": h}) or fits(a, f"fin à deux {w}") or shot(a, f"34-duo-fin-{w}") for w, h in ((320, 568), (412, 915))]
        a.click(".end summary"); assert a.locator(".hist li").count() == 9 and "Le milieu" not in a.inner_text(".hist"); a.reload(); a.wait_for_selector(".duo-end"); assert f"Votre record : {sc}" in a.inner_text(".mot").replace("\u00a0", " ")
        # sur la télé
        tv = player("tele", code, c, "&tele&rapide"); tv.set_viewport_size({"width": 1280, "height": 720}); tv.wait_for_selector(".duo-end"); shot(tv, "35-tv-duo-fin"); b_ = tv.evaluate(FIT); assert not b_, b_
        a.click("[data-do=again]"); tv.wait_for_function("document.body.dataset.phase === 'play'"); shot(tv, "35-tv-duo-question"); turn(P, code, [55], 50); tv.wait_for_selector(".gain.in"); [tv.set_viewport_size({"width": w, "height": h}) or shot(tv, "35-tv-duo-" + m) for m, w, h in sizes if m in ("hd", "ipad")]; b_ = tv.evaluate(FIT); assert not b_, b_
        print(f"à deux : 9 questions, un seul score ({sc} sur 30), record, télé : ok")

    if PART == "tele":
        c = ctx(1920, 1080, 1); tv = player("tele", None, c, "&tele"); tv.wait_for_timeout(500); shot(tv, "20-tv-accueil"); inview(tv, ".links", "accueil télé"); tv.click("#btn-create"); tv.wait_for_selector("#lobby:not([hidden])"); code = tv.inner_text("#lobby-code"); P = {}
        ns = ["Maxime", "Mamie Jo", "Tonton Alain", "Léa", "Hugo", "Sarah", "Papi", "Jeanne", "Marie-Capucine", "Nico", "Lou", "Tom"]
        for n in ns: q = join(n, code, c); q.set_viewport_size({"width": 390, "height": 780}); P[n] = q
        a = P["Maxime"]; tv.wait_for_function("document.querySelectorAll('#players li').length === 12"); tv.bring_to_front(); shot(tv, "21-tv-salon"); shot(a, "21-tel-salon"); inview(tv, "#lobby-foot .btn", "lancer sur la télé"); inview(tv, "#qr", "QR code"); assert "Maxime" in P["Léa"].inner_text("#lobby-foot"), "la télé ne doit pas être le chef"; assert "Télé connectée" in a.inner_text("#opts")
        a.click("[data-do=start]"); tv.wait_for_selector("#intro.land"); tv.wait_for_timeout(700); shot(tv, "22-tv-tirage"); tv.wait_for_selector("#intro", state="hidden"); [q.wait_for_selector("#intro", state="hidden") for q in P.values()]; tv.is_visible("#wake") and tv.click("#wake")
        s = state(tv, code); ids = [s["esprit"], *s["guess"]]; base = 1900 if s["q"].get("y") else 0; write(P[who(P, ids[0])], base + 97); tv.wait_for_selector(".ticks .ok"); shot(tv, "23-tv-question"); assert str(base + 97) not in tv.inner_text("#g-main"), "la télé montre une réponse avant l'heure"
        for i, u in enumerate(ids[1:]): quick(P[who(P, u)], base + [96, 99, 1, 2, 3, 77, 60, 55, 44, 33, 22][i])
        tv.wait_for_function("document.querySelectorAll('.answers .in').length > 4"); shot(tv, "24-tv-suspense"); tv.wait_for_function("document.body.dataset.rv === 'done'", timeout=20000); tv.wait_for_timeout(500); shot(tv, "25-tv-revele"); a.wait_for_timeout(300); shot(a, "25-tel-revele"); assert [x["p"] for x in state(tv, code)["res"]["list"]] == [3, 2, 1] + [0] * 8
        for n, w, h in sizes: tv.set_viewport_size({"width": w, "height": h}); tv.wait_for_timeout(120); b = tv.evaluate(FIT); n == "vieille" and shot(tv, "26-tv-" + n); assert not b, f"révélation à 12, télé {n} : {b[:5]}"
        for q in P.values(): q.goto(q.url + "&rapide"); q.wait_for_selector("#game:not([hidden])")
        print("télé : 12 joueurs, tirage, suspense, révélation sur 5 tailles d'écran : ok"); nxt(a, code)
        long = tv.evaluate("async () => { const E = await import('./js/engine.js'); const l = E.ALL.map((q) => E.phrase(q, 'Marie-Capucine')).sort((a, b) => b.length - a.length); return [[0, 62], [62, 92], [92, 999]].flatMap(([a, b]) => l.filter((x) => x.length >= a && x.length < b).slice(0, 25)); }")
        tv.wait_for_selector("#intro", state="hidden")
        for n, w, h in sizes:
            tv.set_viewport_size({"width": w, "height": h}); tv.wait_for_timeout(100)
            b = tv.evaluate("([l, f]) => { const F = eval('(' + f + ')'), q = document.querySelector('.tv-q .q'), w = document.querySelector('.who b'), o = [q.textContent, w.textContent, q.className], bad = []; w.textContent = 'Marie-Capucine ?'; for (const t of l) { q.textContent = t; q.className = 'q ' + (t.length < 62 ? 'l1' : t.length < 92 ? 'l2' : 'l3'); const x = F(); if (x.length) bad.push(t + ' : ' + x[0]); } q.textContent = l[0]; return bad; }", [long, FIT]); shot(tv, "27-tv-longue-" + n) if n in ("hd", "ipad") else 0; assert not b, f"question longue, télé {n} : {len(b)} {b[:3]}"
        print(f"télé : les {len(long)} questions les plus longues tiennent sur 5 tailles d'écran : ok")

    if PART == "telefin":
        c = ctx(1280, 720, 1); tv = player("tele", None, c, "&tele&rapide"); tv.click("#btn-create"); tv.wait_for_selector("#lobby:not([hidden])"); code = tv.inner_text("#lobby-code"); P = {}
        for n in ["Maxime", "Mamie Jo", "Tonton Alain", "Léa", "Marie-Capucine", "Nico", "Tom"]: P[n] = join(n, code, c, "&rapide")
        a = P["Maxime"]; tv.wait_for_function("document.querySelectorAll('#players li').length === 7"); a.click("[data-do=start]"); k = 0
        while True:
            s = turn(P, code); k += 1
            if s["kind"] == "all": tv.wait_for_timeout(300); shot(tv, "28-tv-tout-le-monde"); b = tv.evaluate(FIT); assert not b, f"dernière question : {b[:4]}"
            nxt(a, code); s = state(a, code)
            if s["phase"] == "end": break
            if s["kind"] == "all" and k > 5: tv.wait_for_timeout(200); shot(tv, "28-tv-derniere")
            assert k < 18
        tv.wait_for_selector(".end"); shot(tv, "29-tv-fin-7"); b = tv.evaluate(FIT); assert not b, f"fin à 7 : {b[:5]}"
        # le même écran avec 12 joueurs, des ex æquo et les prix les plus longs
        tv.evaluate("""(c) => { const k = `md-test:${c}/state`, s = JSON.parse(localStorage.getItem(k)), u = Object.keys(s.pts); for (let i = u.length; i < 12; i++) { const id = 'bot-x' + i; s.bots[id] = ['Marie-Angélina', 'Jean-Sébastien', 'Huguette', 'Kévin', 'Ginette'][i - 7]; s.seats.push(id); s.face[id] = i; s.pts[id] = i; s.wins[id] = 1; } s.pts[u[4]] = s.pts['bot-x7'] = 40; s.win = [u[4], 'bot-x7']; s.wins[u[4]] = 3; s.seq += 9; localStorage.setItem(k, JSON.stringify(s)); }""", code); tv.reload(); tv.wait_for_function("document.querySelectorAll('.podium li').length === 12")
        for n, w, h in sizes: tv.set_viewport_size({"width": w, "height": h}); tv.wait_for_timeout(120); b = tv.evaluate(FIT); shot(tv, "29-tv-fin-" + n) if n in ("hd", "grand") else 0; assert not b, f"fin à 12, télé {n} : {b[:5]}"
        z = c.new_page(); z.goto(URL + "tv/?r=" + code); z.wait_for_url("**/?tele&r=" + code); z.close(); tv.click("[data-do=again]"); tv.wait_for_function("document.body.dataset.phase === 'play'"); assert not tv.locator("#in-name:visible").count(); print("télé : partie à 7 finie, écran de fin, adresse /tv, rejouer depuis la télé : ok")

    if PART == "reprise":
        c, code, P = table(["Alice", "Bruno", "Chloé", "David"]); a, b = P["Alice"], P["Bruno"]; a.click("[data-do=start]"); wait(P, "play"); s = state(a, code); first = [u for u in s["guess"] if u != "local-Alice"][0]; write(P[who(P, first)], 33)
        P.pop("Alice"); a.close(); b.wait_for_function("c => JSON.parse(localStorage.getItem(`md-test:${c}/meta`)).host !== 'local-Alice'", arg=code, timeout=20000); assert first in state(b, code)["sealed"], "une réponse perdue au changement d'arbitre"
        if s["esprit"] == "local-Alice":  # la personne sur la sellette est partie : on peut passer sans attendre
            others = [u for u in s["guess"] if u != first]; [write(P[who(P, u)], 20) for u in others]; b.wait_for_selector("[data-do=skip]"); b.click("[data-do=skip]"); b.wait_for_function("([c, r]) => JSON.parse(localStorage.getItem(`md-test:${c}/state`)).rid !== r", arg=[code, s["rid"]])
        else:
            for u in [s["esprit"], *s["guess"]]:
                if u not in ("local-Alice", first): write(P[who(P, u)], 44)
            b.wait_for_selector(".phone-r")
        a = player("Alice", code, c, "&rapide"); a.wait_for_selector("#game:not([hidden])"); P["Alice"] = a; print("l'arbitre part, un autre prend le relais, il revient : ok")
        P["David"].reload(); P["David"].wait_for_selector("#game:not([hidden])"); e = join("Emma", code, c, "&rapide"); e.wait_for_selector("#game:not([hidden])"); P["Emma"] = e
        if state(b, code)["phase"] == "play": turn(P, code)
        boss = next(q for q in P.values() if q.locator("[data-do=next]").count()); nxt(boss, code); s = state(b, code); assert "local-Emma" in s["guess"] + [s["esprit"]] and "local-Emma" in s["pts"], "la personne arrivée en retard ne joue pas"; turn(P, code); print("page rechargée, joueur en retard qui entre au tour suivant : ok")
        e.goto(URL + "?local=Zoe"); e.fill("#in-name", "Zoé"); e.fill("#in-code", "ZZZZ"); e.click("#btn-join"); e.wait_for_function("document.querySelector('#home-msg').textContent.includes('Aucune partie')"); e.fill("#in-code", ""); e.click("#btn-join"); assert "code" in e.inner_text("#home-msg"); print("mauvais code : ok")
        # le temps passe : ce qui est écrit part tout seul, et personne ne bloque la partie
        c2, code2, P2 = table(["Rose", "Paul", "Jean"]); r = P2["Rose"]; r.click("[data-do=start]"); wait(P2, "play"); s = state(r, code2); g = P2[who(P2, s["guess"][0])]; g.fill("#n", "71"); write(P2[who(P2, s["esprit"])], 70)
        for q in P2.values(): q.evaluate("() => { const f = Date.now; Date.now = () => f.call(Date) + 29000; }")
        g.wait_for_selector(".phone-r", timeout=20000); s = state(r, code2); assert [x["n"] for x in s["res"]["list"]] == [71] and len(s["res"]["none"]) == 1, s["res"]; assert "pas de réponse" in g.inner_text(".none"); print("temps écoulé : le nombre écrit part tout seul, l'absent ne bloque pas : ok")

    if PART == "bots":
        a, code = create("Solo", ctx(), "&rapide"); assert a.locator("#lobby-foot .btn").is_disabled(); a.click("[data-do=bots]"); a.wait_for_function("document.querySelectorAll('#players li').length === 3"); [a.click("[data-do=bots]") or a.wait_for_function(f"document.querySelectorAll('#players li').length === {i}") for i in (4, 5, 6, 7)]; shot(a, "17-robots"); a.click("[data-do=start]"); t0, n = time.time(), 0
        while not a.locator("body[data-phase=end]").count() and time.time() - t0 < 60:
            if a.locator("#n").count(): a.fill("#n", "50"); a.click("#ans .btn"); n += 1
            elif a.locator("[data-do=next]").count(): a.click("[data-do=next]")
            a.wait_for_timeout(120)
        assert a.locator("body[data-phase=end]").count(), "la partie avec les robots ne finit pas"; a.click("[data-do=lobby]"); a.wait_for_selector("[data-do=nobots]"); a.click("[data-do=nobots]"); a.wait_for_function("document.querySelectorAll('#players li').length === 1"); print(f"seul avec six robots : partie finie en {time.time() - t0:.0f} s, {n} réponses, robots retirés : ok")

    if PART == "ecrans":
        for n, w, h in [("mini", 320, 568), ("se", 375, 667), ("moyen", 390, 780), ("tablette", 820, 1180), ("couche", 740, 360)]:
            q = player("Zoe" + n, None, ctx(w, h)); q.wait_for_timeout(300); shot(q, "1-accueil-" + n); fits(q, "accueil " + n); inview(q, ".links", "accueil " + n) if n != "couche" else None
            q.click("[data-do=rules]"); shot(q, "1-regles-" + n) if n in ("mini", "moyen") else 0
            for k in (1, 2): q.click(f"[data-page='{k}']"); shot(q, f"1-regles-{n}-{k + 1}") if n == "moyen" else 0
            inview(q, "#dlg .row:last-child .btn", "règles " + n) if n != "couche" else None; q.click("#dlg [data-do=close]"); q.click("#btn-tele"); assert "facultatif" in q.inner_text("#dlg-in"), "la télé doit être annoncée facultative"; shot(q, "1-tele-" + n) if n == "moyen" else 0; q.context.close()
        c, code, P = table(["Marie-Capucine", "Jean-Christophe"[:14], "Maximilienne"]); a = P["Marie-Capucine"]; a.click("[data-do=start]"); wait(P, "play"); s = state(a, code); m = P[who(P, s["guess"][0])]; e = P[who(P, s["esprit"])]
        L = "async () => { const E = await import('./js/engine.js'); return E.ALL.map((q) => [E.phrase(q, 'Marie-Capucine'), q.u, !!q.y]); }"
        FITQ = """([l, H]) => { const q = document.querySelector('.q'), b = document.querySelector('#ans .btn'), u = document.querySelector('.box span') || document.querySelector('.box').appendChild(document.createElement('span')), bad = []; for (const [t, un] of l) { q.textContent = t; u.textContent = un; q.className = 'q ' + (t.length < 62 ? 'l1' : t.length < 92 ? 'l2' : 'l3'); const r = b.getBoundingClientRect(), i = document.querySelector('#n').getBoundingClientRect(); if (r.bottom > H || i.width < 120 || document.documentElement.scrollWidth > innerWidth) bad.push(t + ' ' + Math.round(r.bottom) + ' ' + Math.round(i.width)); } const w = l.reduce((x, y) => (y[0].length > x[0].length ? y : x)); q.textContent = w[0]; return bad; }"""
        for n, w, h in [("mini", 320, 568), ("se", 375, 667)]:
            for lab, pg in (("medium", m), ("esprit", e)):
                pg.set_viewport_size({"width": w, "height": h}); l = pg.evaluate(L); b = pg.evaluate(FITQ, [l, h]); shot(pg, f"4-longue-{lab}-{n}"); assert not b, f"{lab} {n} : {len(b)} questions ne tiennent pas : {b[:4]}"
        print(f"les {len(l)} questions tiennent sur un petit téléphone, question, case et bouton : ok")
        # iPhone : le clavier recouvre la page (hauteur visible 300, décalée de 0 ou de 250). La question, la case et le bouton restent visibles
        for off in (0, 250):
            for vh in (300, 285) if off else (320,):
                m.set_viewport_size({"width": 375, "height": 667}); m.focus("#n"); m.evaluate("([h, o]) => { for (const [k, v] of [['height', h], ['offsetTop', o]]) Object.defineProperty(visualViewport, k, { get: () => v, configurable: true }); visualViewport.dispatchEvent(new Event('resize')); }", [vh, off])
                assert m.locator("body.kb").count(); shot(m, f"4-clavier-{off}-{vh}")
                for x in (".q", "#n", "#ans .btn"): r = m.locator(x).first.bounding_box(); assert r["y"] >= off - 1 and r["y"] + r["height"] <= off + vh + 1, f"clavier d'iPhone {vh} : {x} caché {r}"
        m.evaluate("delete visualViewport.height; delete visualViewport.offsetTop; visualViewport.dispatchEvent(new Event('resize'))"); assert not m.locator("body.kb").count(), "le jeu reste serré, clavier fermé"; print("clavier d'iPhone : ok")
        # Android : le clavier réduit la page
        m.set_viewport_size({"width": 360, "height": 340}); m.focus("#n"); m.wait_for_timeout(100); shot(m, "4-clavier-android"); [inview(m, x, "clavier Android " + x) for x in (".q", "#n", "#ans .btn")]

    print(f"erreurs : {errors or 'aucune'} ({time.time() - T0:.0f} s)"); br.close(); sys.exit(1 if errors else 0)
