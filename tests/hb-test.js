/* Hand & Brain: four humans online (8x8), brain/hand permissions, type filter, stored choices, ratings; computers as brain and hand on both boards; 4x8 */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9110);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
const NOISE = /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|Failed to load resource/;
const names = ['alice', 'bob', 'carol', 'dave'];
(async () => {
  const db = await mock.create(MP, { halfchess: { duo: {} } });
  const br = await chromium.launch();
  async function newPage(user, w = 390, h = 844) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { if (u) localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u[0].toUpperCase() + u.slice(1) })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) pg.errs.push(m.text()); });
    return pg;
  }
  const now = Date.now();
  function room(bd, seats, extra) { const p = {}; seats.forEach((s, i) => { p[i] = s.bot ? { id: 'bot:' + s.bot, name: 'Computer', k: 'bot', r: 1200, t: i < 2 ? 1 : 2 } : { id: 'u:' + s, name: s[0].toUpperCase() + s.slice(1), k: s, r: 1200, t: i < 2 ? 1 : 2 }; }); return Object.assign({ v: 1, bd, created: now, n: 4, k: 1, tm: 'r', hb: true, tc: { base: 600, inc: 0 }, mv: '', go: now, p }, extra || {}); }
  const H = async (P, f, a) => P.evaluate(([f, a]) => { const X = window.__hc.hbx, D = window.__hc.duo(); return X[f](D, ...(a || [])); }, [f, a || []]);
  const ready = P => P.waitForFunction(() => { const D = window.__hc && window.__hc.duo && window.__hc.duo(); return D && D.started && document.getElementById('hbBar'); }, null, { timeout: 25000 });
  const clickSq = async (P, name) => { const r = await P.evaluate(n => { const X = window.__hc.hbx, D = window.__hc.duo(); return X.rect(X.sq(D, n)); }, name); await P.mouse.click(r.x, r.y); };

  // ---------- 1. four humans on the 8x8 board
  db.put('halfchess/duo/HBF01', room('f', names));
  const P = []; for (const n of names) P.push(await newPage(n));
  for (let i = 0; i < 4; i++) await P[i].goto(URL + '#d=HBF01');
  for (const x of P) await ready(x);
  const [A, B, C, D4] = P;
  ok(await A.evaluate(() => document.querySelectorAll('#hbBar .hbt').length) === 6, 'bar has the six piece types');
  ok(await A.evaluate(() => window.__hc.duo().seat) === 0 && await B.evaluate(() => window.__hc.duo().seat) === 1 && await D4.evaluate(() => window.__hc.duo().seat) === 3, 'seats 0..3 are alice, bob, carol, dave in order');
  // before the brain speaks the hand cannot move
  ok(await H(A, 'canName') === false && await H(B, 'canName') === true, 'only the brain may name the type at the start');
  await clickSq(A, 'e2'); await clickSq(A, 'e4'); await A.waitForTimeout(300);
  ok(await A.evaluate(() => window.__hc.duo().game.moves.length) === 0, 'hand cannot move before the brain names a type');
  const dis = await B.$$eval('#hbBar .hbt', els => els.map(e => e.getAttribute('data-t') + (e.disabled ? '0' : '1')).join(','));
  ok(dis === 'p1,n1,b0,r0,q0,k0', 'brain sees only pawn and knight enabled at the start: ' + dis);
  ok(await A.$$eval('#hbBar .hbt', els => els.every(e => e.disabled)), 'the hand sees the buttons disabled');
  await B.screenshot({ path: '/home/claude/work/shots/hb-brain-390.png' });
  await B.click('#hbBar .hbt[data-t=n]');
  for (const x of P) await x.waitForFunction(() => window.__hc.hbx.type(window.__hc.duo()) === 'n', null, { timeout: 8000 });
  ok(db.get('halfchess/duo/HBF01/hbt/0') === 'n', 'the choice is stored in the room (hbt/0 = n)');
  ok(await H(A, 'filter').then(a => a.length) === 4, 'the hand has exactly the 4 knight moves');
  await A.screenshot({ path: '/home/claude/work/shots/hb-hand-390.png' });
  await clickSq(A, 'e2'); await A.waitForTimeout(200);
  ok(await A.evaluate(() => window.__hc.duo().sel) !== 12, 'a pawn cannot be picked when the brain said knight');
  await clickSq(A, 'g1'); await clickSq(A, 'f3'); await A.waitForTimeout(400);
  for (const x of P) await x.waitForFunction(() => window.__hc.duo().game.moves.length === 1, null, { timeout: 8000 });
  ok(db.get('halfchess/duo/HBF01/mv') === 'g1f3', 'the knight move reached the room');
  ok(await H(C, 'canName') === false && await H(D4, 'canName') === true, 'next: black\'s brain names, black\'s hand waits');
  ok(await H(B, 'choose', ['p']) === false && await H(C, 'choose', ['p']) === false, 'wrong players cannot name the type');
  await D4.click('#hbBar .hbt[data-t=p]');
  for (const x of P) await x.waitForFunction(() => window.__hc.hbx.type(window.__hc.duo()) === 'p', null, { timeout: 8000 });
  ok(await C.evaluate(() => !window.__hc.duo().sel || window.__hc.duo().sel < 0), 'nothing selected yet');
  await clickSq(C, 'e7'); await clickSq(C, 'e5'); await C.waitForTimeout(400);
  for (const x of P) await x.waitForFunction(() => window.__hc.duo().game.moves.length === 2, null, { timeout: 8000 });
  // random play, 60 plies: brain picks a random legal type, hand a random legal move of it
  let plies = 2;
  for (let it = 0; it < 400 && plies < 62; it++) {
    const st = await A.evaluate(() => { const D = window.__hc.duo(); return { n: D.game.moves.length, over: D.over }; });
    if (st.over) break;
    const mover = await A.evaluate(() => { const D = window.__hc.duo(), m = window.__hc.duo ? D.room && D.room : null; return { named: !!window.__hc.hbx.type(D), ply: D.game.moves.length }; });
    const brainIdx = (mover.ply % 2) * 2 + 1, handIdx = (mover.ply % 2) * 2;
    if (!mover.named) {
      const ts = await P[brainIdx].evaluate(() => Object.keys(window.__hc.hbx.legalTypes(window.__hc.duo())));
      await P[brainIdx].click('#hbBar .hbt[data-t=' + ts[(Math.random() * ts.length) | 0] + ']:not([disabled])');
    } else {
      const ucis = await P[handIdx].evaluate(() => { const X = window.__hc.hbx, D = window.__hc.duo(); return X.filter(D).map(m => D.core.uci(m)); });
      let u = ucis[(Math.random() * ucis.length) | 0];
      if (u && u.length > 4) u = ucis.find(x => x.length === 4) || u;
      if (u.length > 4) { await P[handIdx].evaluate(u => { window.__hc.duoFns ? 0 : 0; }, u); }
      await P[handIdx].evaluate(([u]) => { const X = window.__hc.hbx, D = window.__hc.duo(); X.tap(D, X.sq(D, u.slice(0, 2)), X.sq(D, u.slice(2, 4))); }, [u]);
      const q = P[handIdx].locator('[data-v]:not([data-v=go])').first();
      if (await q.count()) await q.click().catch(() => { });
    }
    await A.waitForTimeout(90);
    const n2 = await A.evaluate(() => window.__hc.duo().game.moves.length); if (n2 > plies) plies = n2;
  }
  await A.waitForTimeout(800);
  const mvs = []; for (const x of P) mvs.push(await x.evaluate(() => window.__hc.duo().game.moves.join(' ')));
  ok(plies >= 30 && mvs.every(m => m === mvs[0]), 'all four clients hold the same ' + mvs[0].split(' ').length + ' moves');
  ok(db.get('halfchess/duo/HBF01/mv') === mvs[0], 'room holds the same moves');
  for (let i = 0; i < 4; i++) { const bad = await P[i].evaluate(() => window.__hc.hbx.verify(window.__hc.duo())); ok(bad.length === 0, 'client ' + names[i] + ': every move is of the type the brain named ' + JSON.stringify(bad.slice(0, 3))); }
  const hbt = db.get('halfchess/duo/HBF01/hbt'); const nt = hbt ? Object.keys(hbt).length : 0;
  ok(nt >= mvs[0].split(' ').length, 'a type is stored for each move (' + nt + ')');
  await A.screenshot({ path: '/home/claude/work/shots/hb-play-390.png' });
  // end the game: dave resigns -> team 1 wins; ratings go under hbrankf only
  await D4.evaluate(() => { const D = window.__hc.duo(); if (!D.over) { document.querySelector('[data-d=resign]').click(); } });
  await D4.waitForSelector('[data-v=go]', { timeout: 5000 }).catch(() => { }); if (await D4.locator('[data-v=go]').count()) await D4.click('[data-v=go]');
  await A.waitForFunction(() => window.__hc.duo().over, null, { timeout: 10000 });
  await A.waitForTimeout(2500);
  const rows = names.map(n => db.get('halfchess/hbrankf/' + n));
  console.log('hbrankf', JSON.stringify(rows));
  ok(rows.every(r => r && r.g === 1), 'all four players have a rating row under hbrankf');
  ok(rows[0].r > 1200 && rows[2].r < 1200, 'the winners gained and the losers lost');
  ok(names.every(n => !(db.get('halfchess/duorankf/' + n) || {}).g && !(db.get('halfchess/duorank/' + n) || {}).g), 'Duo ratings are untouched');
  ok(await A.evaluate(() => [...document.querySelectorAll('[data-d=drev],[data-d=analyse],[data-d=view]')].length) > 0, 'analysis is offered after the game');
  await A.screenshot({ path: '/home/claude/work/shots/hb-over-390.png' });

  // ---------- 2. brain away: the hand may name the type
  db.put('halfchess/duo/HBAWAY', room('h', names, { go: Date.now() - 10 * 60 * 1000 }));
  const AA = await newPage('alice'); await AA.goto(URL + '#d=HBAWAY'); await ready(AA);
  ok(await H(AA, 'canName') === true, 'brain away for a while: his hand can name the type');
  ok(await AA.evaluate(() => document.querySelector('#duoWrap').classList.contains('hb') && !document.querySelector('#duoWrap').classList.contains('f8')), '4x8 room: hb layout class, no 8x8 class');

  // ---------- 3. computers: bot hand with a human brain (alice = seat 1), both boards
  for (const bd of ['f', 'h']) {
    const code = 'HBB' + bd.toUpperCase();
    db.put('halfchess/duo/' + code, room(bd, [{ bot: 2 }, 'alice', { bot: 3 }, { bot: 2 }]));
    const Q = await newPage('alice'); await Q.goto(URL + '#d=' + code); await ready(Q);
    let ms = 0;
    for (let it = 0; it < 260 && ms < 16; it++) {
      const s = await Q.evaluate(() => { const D = window.__hc.duo(), X = window.__hc.hbx; return { over: D.over, n: D.game.moves.length, named: X.type(D), can: X.canName(D) }; });
      if (s.over) break;
      if (s.can) { const ts = await Q.evaluate(() => Object.keys(window.__hc.hbx.legalTypes(window.__hc.duo()))); await Q.click('#hbBar .hbt[data-t=' + ts[(Math.random() * ts.length) | 0] + ']:not([disabled])'); }
      ms = s.n; await Q.waitForTimeout(250);
    }
    const res = await Q.evaluate(() => { const D = window.__hc.duo(); return { n: D.game.moves.length, bad: window.__hc.hbx.verify(D), files: D.core.FILES }; });
    ok(res.n >= 16 && res.bad.length === 0, bd + ': computers played as hands and brains, ' + res.n + ' plies, all of the named type ' + JSON.stringify(res.bad.slice(0, 3)));
    ok(db.get('halfchess/duo/' + code + '/hbt/0') != null, bd + ': the computer brain\'s choice is stored too');
    await Q.screenshot({ path: '/home/claude/work/shots/hb-bots-' + bd + '-390.png' });
    ok(Q.errs.length === 0, bd + ': no page errors ' + JSON.stringify(Q.errs.slice(0, 2)));
    await Q.context().close();
  }
  // ---------- 4. bot as brain with a human hand (alice = seat 0)
  db.put('halfchess/duo/HBC01', room('f', ['alice', { bot: 3 }, { bot: 2 }, { bot: 2 }]));
  const W = await newPage('alice', 1280, 800); await W.goto(URL + '#d=HBC01'); await ready(W);
  let done = 0;
  for (let it = 0; it < 300 && done < 10; it++) {
    const s = await W.evaluate(() => { const D = window.__hc.duo(), X = window.__hc.hbx; return { over: D.over, n: D.game.moves.length, can: window.__hc.hbx.type(D) && D.game.moves.length % 2 === 0 }; });
    if (s.over) break;
    if (s.can) { const u = await W.evaluate(() => { const X = window.__hc.hbx, D = window.__hc.duo(); const l = X.filter(D).map(m => D.core.uci(m)).filter(x => x.length === 4); return l[(Math.random() * l.length) | 0]; }); if (u) await W.evaluate(u => { const X = window.__hc.hbx, D = window.__hc.duo(); X.tap(D, X.sq(D, u.slice(0, 2)), X.sq(D, u.slice(2, 4))); }, u); }
    done = s.n; await W.waitForTimeout(300);
  }
  ok(done >= 10 && (await W.evaluate(() => window.__hc.hbx.verify(window.__hc.duo()).length)) === 0, 'computer brain names, human hand plays (' + done + ' plies)');
  await W.screenshot({ path: '/home/claude/work/shots/hb-desktop-1280.png' });
  ok(W.errs.length === 0, 'no page errors on desktop ' + JSON.stringify(W.errs.slice(0, 2)));
  for (const x of [...P, AA]) ok(x.errs.length === 0, 'no page errors ' + JSON.stringify(x.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
