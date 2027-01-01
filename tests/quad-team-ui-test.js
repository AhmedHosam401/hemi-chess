/* Alliance chess on the three big boards (tx, tc4, tp4): four humans online, colours, turn order, rotation, team bar, takeover display, computers, matchmaking pages */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9120);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
const NOISE = /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|Failed to load resource/;
const names = ['alice', 'bob', 'carol', 'dave'];
(async () => {
  const db = await mock.create(MP, { halfchess: { quad: {} } });
  const br = await chromium.launch();
  async function newPage(user, w = 390, h = 844) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { if (u) localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u[0].toUpperCase() + u.slice(1) })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) pg.errs.push(m.text()); });
    return pg;
  }
  const now = Date.now();
  function room(bd, seats, extra) {
    const p = {}; seats.forEach((s, i) => { p[i] = s.bot ? { id: 'bot:' + s.bot, name: 'Computer', k: 'bot', r: 1200 } : { id: 'u:' + s, name: s[0].toUpperCase() + s.slice(1), k: s, r: 1200 }; });
    return Object.assign({ v: 1, bd, created: now, tc: { base: 600, inc: 0 }, mv: '', p, go: now }, extra || {});
  }
  const ready = P => P.waitForFunction(() => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return D && D.started && document.getElementById('qBoard'); }, null, { timeout: 25000 });
  const Q = P => P.evaluate(() => { const D = window.__hc.qx.D(); return { n: D.game.entries.length, turn: D.game.turn, seat: D.seat, over: D.over, rot: D.rot, bd: D.bd, alive: Array.from(D.game.pos.alive) }; });
  async function playRandom(P, maxPlies, stopWhen) {
    let n = 0;
    for (let it = 0; it < maxPlies * 6 && n < maxPlies; it++) {
      const st = []; for (const x of P) st.push(await Q(x));
      if (st[0].over) break;
      const t = st[0].turn, who = st.findIndex(s => s.seat === t);
      if (who < 0) { await P[0].waitForTimeout(100); continue; }
      const u = await P[who].evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); const m = lg[(Math.random() * lg.length) | 0]; const u = HCQ_uci(m); return u; function HCQ_uci(m) { return window.__hc.qx.uci(m); } });
      await P[who].evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u);
      await Promise.all(P.map(x => x.waitForFunction(k => window.__hc.qx.D().game.entries.length >= k, st[0].n + 1, { timeout: 8000 })));
      n++;
      if (stopWhen && await stopWhen()) break;
    }
    return n;
  }
  for (const bd of ['tx', 'tc4', 'tp4']) {
    console.log('=== ' + bd);
    const code = 'T' + bd.toUpperCase().padEnd(4, 'Z');
    db.put('halfchess/quad/' + code, room(bd, names));
    const P = []; for (const n of names) P.push(await newPage(n));
    for (let i = 0; i < 4; i++) await P[i].goto(URL + '#q=' + code);
    for (const x of P) await ready(x);
    const st0 = []; for (const x of P) st0.push(await Q(x));
    ok(st0.every((s, i) => s.seat === i && s.bd === bd), bd + ': seats 0..3 in order, board ' + bd);
    ok(st0.every((s, i) => s.rot === i), bd + ': every player has his own army at the bottom (rotation = seat)');
    ok(await P[0].evaluate(() => !!document.getElementById('qEv')), bd + ': the team bar is there');
    ok(await P[0].evaluate(() => document.querySelector('#qWrap').getAttribute('data-bd')) === bd, bd + ': board id on the wrapper');
    ok(await P[0].evaluate(() => document.documentElement.hasAttribute('data-qt') || document.body.hasAttribute('data-qt') || !!document.querySelector('[data-qt]')), bd + ': team colours switched on');
    const title = await P[0].evaluate(() => document.querySelector('#hdrTitle').innerText + ' ' + document.querySelector('#duoGame').innerText.slice(0, 80));
    ok(/التحالف|Alliance/.test(title), bd + ': title says Alliance: ' + title.replace(/\n/g, ' | '));
    ok(!/صليب|UNO/i.test(await P[0].evaluate(() => document.body.innerText)), bd + ': no forbidden words on screen');
    await P[0].screenshot({ path: '/home/claude/work/shots/tq-' + bd + '-alice.png' });
    await P[2].screenshot({ path: '/home/claude/work/shots/tq-' + bd + '-carol.png' });
    // turn order: blue(0) → green(2) → red(1) → yellow(3)
    const order = [];
    for (let k = 0; k < 4; k++) { const s = await Q(P[0]); order.push(s.turn); const who = s.turn; const u = await P[who].evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); return X.uci(lg[(Math.random() * lg.length) | 0]); }); await P[who].evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u); await Promise.all(P.map(x => x.waitForFunction(n => window.__hc.qx.D().game.entries.length >= n, k + 1, { timeout: 8000 }))); }
    ok(order.join() === '0,2,1,3', bd + ': turn order blue, green, red, yellow: ' + order.join());
    // a real tap move for the player to move (blue)
    const mv = await P[0].evaluate(() => { const X = window.__hc.qx, D = X.D(); return D.game.turn; });
    ok(mv === 0, bd + ': back to blue');
    const tap = await P[0].evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); const m = lg[0]; return { f: HCQ_from(m), t: HCQ_to(m) }; function HCQ_from(m) { return X.from(m); } function HCQ_to(m) { return X.to(m); } });
    const r1 = await P[0].evaluate(f => window.__hc.qx.rect(f), tap.f); await P[0].mouse.click(r1.x, r1.y); await P[0].waitForTimeout(150);
    const r2 = await P[0].evaluate(t => window.__hc.qx.rect(t), tap.t); await P[0].mouse.click(r2.x, r2.y);
    await Promise.all(P.map(x => x.waitForFunction(() => window.__hc.qx.D().game.entries.length === 5, null, { timeout: 8000 })));
    ok(true, bd + ': a move made by tapping reaches everybody');
    const mvStored = db.get('halfchess/quad/' + code + '/mv');
    ok(String(mvStored).split(' ').length === 5, bd + ': the record in the room has 5 moves');
    // random play, then a player runs out of time (a takeover) and the game goes on
    await playRandom(P, 40);
    const before = await Q(P[0]);
    ok(!before.over && before.n >= 45, bd + ': 45 moves played, game goes on (' + before.n + ')');
    // army 1 (red, bob) runs out of time → his partner (blue, alice) takes the army over
    await P[0].evaluate(() => window.__hc.qx.flag(window.__hc.qx.D(), 1));
    await Promise.all(P.map(x => x.waitForFunction(() => window.__hc.qx.D().game.entries.some(e => e.t === 'x'), null, { timeout: 8000 })));
    const af = await P[2].evaluate(() => { const D = window.__hc.qx.D(), g = D.game, o = g.out.map(x => ({ p: x.p, heir: x.heir })); let own1 = 0, own0 = 0, px = 0; for (const s of window.__hc.qx.sqs()) { const c = g.pos.board[s]; if (c && (c >> 3) === 1) own1++; if (c && (c >> 3) === 0) own0++; } return { o, own1, own0, over: D.over }; });
    ok(af.o.length === 1 && af.o[0].p === 1 && af.o[0].heir === 0 && af.own1 === 1, bd + ': red ran out of time: partner took the army, only the dead king stays ' + JSON.stringify(af));
    await P[0].screenshot({ path: '/home/claude/work/shots/tq-' + bd + '-takeover.png' });
    // blue plays on for both armies for a while; the pieces of the new army are shown
    await playRandom(P, 30);
    const fin = await Q(P[0]);
    ok(fin.n > before.n + 20 || fin.over, bd + ': the game goes on after the takeover (' + fin.n + ')');
    await P[2].evaluate(() => window.__hc.qx.resign(window.__hc.qx.D()));
    await P[2].waitForSelector('[data-v=go]', { timeout: 5000 }); await P[2].click('[data-v=go]');
    for (const x of P) await x.waitForFunction(() => window.__hc.qx.D().over, null, { timeout: 8000 });
    const rs = await P[0].evaluate(() => { const r = window.__hc.qx.D().result; return { team: r.team, win: r.win }; });
    ok(rs.team === 0 && rs.win.join() === '0,1', bd + ': green resigned: the whole green+yellow team loses, blue+red win ' + JSON.stringify(rs));
    await P[0].screenshot({ path: '/home/claude/work/shots/tq-' + bd + '-end.png' });
    for (const x of P) ok(x.errs.length === 0, bd + ': no page errors ' + (x.errs[0] || ''));
    for (const x of P) await x.context().close();
  }
  await br.close(); db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
