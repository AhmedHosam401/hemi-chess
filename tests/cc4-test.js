/* Cards on the 4x8 half board: same rules as the 8x8 game, own board picker + rating path, vs computer, online room */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9102);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
const NOISE = /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|Failed to load resource/;
(async () => {
  const db = await mock.create(MP, { halfchess: { cc: {} } });
  const br = await chromium.launch();
  async function newPage(user, w = 390, h = 844) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { if (u) localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u[0].toUpperCase() + u.slice(1) })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) pg.errs.push(m.text()); });
    return pg;
  }
  // ---- 1. rules level: random playouts on both boards
  const pg = await newPage('tester');
  await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.waitForFunction(() => window.__hc && window.__hc.ccx);
  const out = await pg.evaluate(() => {
    const X = window.__hc.ccx, res = {};
    for (const bd of ['c', 'ch']) {
      X.use(bd); const G = X.G(), C = X.core(); let bad = [], fin = 0, cats = {}, plies = 0;
      const N = bd === 'ch' ? 150 : 40;
      for (let g = 0; g < N; g++) {
        const S = G.newGame(1 + g * 7919, g & 1), D = { S }; let n = 0;
        try {
          while (!S.result && n < 900) {
            const t = window.__hc.ccBotAny(D); if (t == null) { bad.push('no token phase=' + S.phase + ' g=' + g); break; }
            if (!G.apply(S, t)) { bad.push('rejected ' + t + ' phase=' + S.phase + ' g=' + g); break; }
            n++;
            if (S.card) cats[S.card.cat] = (cats[S.card.cat] || 0) + 1;
            const b = S.pos.board; let k1 = 0, k2 = 0, bp = 0;
            for (let s = 0; s < b.length; s++) { if (b[s] === 6) k1++; if (b[s] === -6) k2++; if (Math.abs(b[s]) === 1 && (C.RANK[s] === 0 || C.RANK[s] === C.RANKS - 1)) bp++; }
            if (k1 !== 1 || k2 !== 1) { if (!S.result) bad.push('kings ' + k1 + ',' + k2 + ' g=' + g + ' n=' + n); break; }
            if (bp) { bad.push('pawn on back rank g=' + g); break; }
          }
        } catch (e) { bad.push('exception ' + e.message + ' g=' + g); }
        if (S.result) fin++; plies += n;
      }
      res[bd] = { bad: bad.slice(0, 5), nbad: bad.length, fin, N, cats, avg: Math.round(plies / N), files: C.FILES, ranks: C.RANKS, nsq: C.NSQ };
    }
    return res;
  });
  console.log(JSON.stringify(out));
  for (const bd of ['c', 'ch']) {
    const o = out[bd];
    ok(o.nbad === 0, bd + ': no rule errors in ' + o.N + ' random playouts ' + JSON.stringify(o.bad));
    ok(o.fin > o.N * 0.3, bd + ': many playouts reach a result (' + o.fin + '/' + o.N + ')');
    ok(['move', 'revive', 'piece', 'freeze', 'undo', 'take', 'block'].every(c => o.cats[c] > 0), bd + ': every card category appears ' + JSON.stringify(o.cats));
  }
  ok(out.ch.files === 4 && out.ch.nsq === 32 && out.c.files === 8, 'boards: 4x8 = 32 squares, 8x8 files = 8');
  // piece cards never offer a queen on the half board at the start
  const q = await pg.evaluate(() => { const X = window.__hc.ccx; X.use('ch'); const G = X.G(); let queen = 0; for (let g = 0; g < 200; g++) { const S = G.newGame(5000 + g, 0), D = { S }; for (let i = 0; i < 6 && !S.result; i++) { const t = window.__hc.ccBotAny(D); if (t == null) break; G.apply(S, t); if (S.card && S.card.cat === 'piece' && S.only === 5 && !Array.from(S.pos.board).some(v => Math.abs(v) === 5)) queen++;          /* a queen card is fine once a queen exists (a recruited pawn can promote) */ } } X.use('c'); return queen; });
  ok(q === 0, 'no queen piece-card on the half board (' + q + ')');
  // ---- 2. the by-board view + the Cards board picker
  await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
  const games = await pg.$$eval('.bcard', e => e.map(x => x.getAttribute('data-board') + ':' + [...x.querySelectorAll('.bgame')].map(g => g.getAttribute('data-g')).join('+')));
  console.log(games.join(' | '));
  ok(games[0] === 'f:duo+alli+hb+cc+cc4+race+tour' && games[1] === 'h:duo+hb+cc+cc4+race+tour', 'Cards is listed on 8x8 and 4x8: ' + games.slice(0, 2).join(' | '));
  await pg.click('.bcard[data-board=h] .bgame[data-g=cc]'); await pg.waitForSelector('.seg.ccbd');
  ok(await pg.locator('.seg.ccbd button.on').getAttribute('data-b') === 'ch', 'opening Cards from the 4x8 card selects the 4x8 board');
  ok((await pg.locator('.dtitle').innerText()).indexOf('4×8') >= 0, 'the title names the 4x8 board');
  await pg.reload(); await pg.waitForSelector('.seg.ccbd');
  ok(await pg.locator('.seg.ccbd button.on').getAttribute('data-b') === 'ch', 'refresh keeps the 4x8 board on the Cards page');
  await pg.click('.seg.ccbd button[data-b=c]'); ok(await pg.locator('.seg.ccbd button.on').getAttribute('data-b') === 'c', 'switch to 8x8');
  await pg.click('.seg.ccbd button[data-b=ch]');
  // ---- 3. vs the computer on the 4x8 board
  await pg.click('[data-cc=bot]'); await pg.waitForSelector('[data-v=go]'); await pg.click('[data-v=go]');
  await pg.waitForFunction(() => { const D = window.__hc.cc(); return D && D.started && D.bd === 'ch'; });
  ok(await pg.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 32, 'vs computer: the board has 32 squares');
  ok(await pg.evaluate(() => document.querySelector('#ccWrap').classList.contains('cc12') && !document.querySelector('#ccWrap').classList.contains('f8')), 'vs computer: 4x8 layout class');
  const noOverflow = await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(noOverflow, 'no sideways scroll at 390px');
  await pg.screenshot({ path: '/home/claude/work/shots/cc4-bot-390.png' });
  // play with random legal tokens for a while; the computer must answer
  let plies0 = 0;
  for (let i = 0; i < 60; i++) {
    const r = await pg.evaluate(() => { const D = window.__hc.cc(); if (!D || D.over) return 'over'; const mine = D.S.phase !== 'over' && window.__hc.ccx.G().seatOf(D.S, D.S.color) === D.seat; if (!mine) return 'wait'; const t = window.__hc.ccBotAny(D); if (t == null) return 'none'; window.__hc.ccx.human(D, t); return 'moved'; });
    if (r === 'over') break; await pg.waitForTimeout(r === 'wait' ? 400 : 120);
  }
  const st = await pg.evaluate(() => { const D = window.__hc.cc(); return { n: D.toks.length, over: D.over, seats: D.S.log.map(l => l.seat).join('') }; });
  ok(st.n > 12 && /0/.test(st.seats) && /1/.test(st.seats), 'vs computer: both sides played (' + st.n + ' tokens)');
  await pg.screenshot({ path: '/home/claude/work/shots/cc4-bot-390b.png' });
  // ---- 4. online: two clients in a 4x8 room, rating written under the 4x8 path
  const A = await newPage('alice'), B = await newPage('bob');
  const now = Date.now();
  db.put('halfchess/cc/ROOM4', { v: 2, bd: 'ch', created: now, seed: 4242, sw: 0, tc: { base: 600, inc: 0 }, mv: '', go: now, p: { 0: { id: 'u:alice', name: 'Alice', k: 'alice', r: 1200 }, 1: { id: 'u:bob', name: 'Bob', k: 'bob', r: 1200 } } });
  await A.goto(URL + '#c=ROOM4'); await B.goto(URL + '#c=ROOM4');
  for (const P of [A, B]) await P.waitForFunction(() => { const D = window.__hc && window.__hc.cc && window.__hc.cc(); return D && D.started && D.bd === 'ch'; }, null, { timeout: 20000 });
  ok(await A.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 32 && await B.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 32, 'online: both clients show the 4x8 board');
  let moved = 0;
  for (let i = 0; i < 60 && moved < 24; i++) {
    for (const P of [A, B]) {
      const r = await P.evaluate(() => { const D = window.__hc.cc(); if (!D || D.over) return 'over'; if (window.__hc.ccx.G().seatOf(D.S, D.S.color) !== D.seat) return 'wait'; const t = window.__hc.ccBotAny(D); if (t == null) return 'none'; window.__hc.ccx.human(D, t); return 'moved'; });
      if (r === 'moved') moved++;
    }
    await A.waitForTimeout(150);
  }
  await A.waitForTimeout(800);
  const ta = await A.evaluate(() => window.__hc.cc().toks.join(',')), tb = await B.evaluate(() => window.__hc.cc().toks.join(','));
  ok(ta.length > 0 && ta === tb, 'online: both clients hold the same ' + ta.split(',').length + ' tokens');
  await A.screenshot({ path: '/home/claude/work/shots/cc4-online-390.png' });
  await A.evaluate(() => window.__hc.ccx.resign(window.__hc.cc()));
  await A.waitForSelector('[data-v=go]'); await A.click('[data-v=go]');
  await A.waitForTimeout(2500);
  const mv = db.get('halfchess/cc/ROOM4/mv') || '';
  const ra = db.get('halfchess/ccrankh/alice'), rb = db.get('halfchess/ccrankh/bob');
  console.log('mv length', mv.length, 'rank alice', JSON.stringify(ra), 'bob', JSON.stringify(rb), 'old path', JSON.stringify(db.get('halfchess/ccrank')));
  ok(mv.length >= 16 ? (ra && ra.g === 1 && rb && rb.g === 1) : true, 'online: after the game both ratings are under ccrankh');
  ok(!db.get('halfchess/ccrank/alice') || !db.get('halfchess/ccrank/alice').g, 'online: the 8x8 rating path is untouched by a 4x8 game');
  // ---- 5. desktop layout
  const W = await newPage('tester', 1280, 800);
  await W.goto(URL + '#c=ROOM4'); await W.waitForFunction(() => { const D = window.__hc && window.__hc.cc && window.__hc.cc(); return D && D.started; }, null, { timeout: 20000 }).catch(() => { });
  await W.waitForTimeout(1800); await W.screenshot({ path: '/home/claude/work/shots/cc4-online-1280.png' });
  // ---- 6. the 8x8 game still works (one online smoke path)
  const now2 = Date.now();
  db.put('halfchess/cc/ROOM8', { v: 2, created: now2, seed: 77, sw: 1, tc: { base: 600, inc: 0 }, mv: '', go: now2, p: { 0: { id: 'u:alice', name: 'Alice', k: 'alice', r: 1200 }, 1: { id: 'u:bob', name: 'Bob', k: 'bob', r: 1200 } } });
  await A.goto(URL + '#c=ROOM8'); await A.waitForFunction(() => { const D = window.__hc.cc(); return D && D.started && D.bd === 'c'; }, null, { timeout: 20000 });
  ok(await A.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 64, '8x8 room still shows 64 squares (old rooms have no board field)');
  for (const P of [A, B, pg, W]) ok(P.errs.length === 0, 'no page errors ' + JSON.stringify(P.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
