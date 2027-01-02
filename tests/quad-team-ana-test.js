/* Alliance on the big boards: analysis board (team bar, arrows, moves for all four armies), review of a finished game (the engine bar and the graph), saved game, rating */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9122);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
const NOISE = /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|Failed to load resource/;
(async () => {
  const db = await mock.create(MP, { halfchess: { quad: {}, mq: {} } });
  const br = await chromium.launch();
  async function newPage(user, w = 390, h = 844) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { if (u) localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u[0].toUpperCase() + u.slice(1) })); localStorage.setItem('hc_anabar', '1'); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) pg.errs.push(m.text()); });
    return pg;
  }
  for (const bd of ['tx', 'tc4', 'tp4']) {
    console.log('=== ' + bd);
    const board = bd === 'tx' ? 'x' : bd === 'tc4' ? 'c4' : 'p4';
    const pg = await newPage('alice');
    await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
    await pg.click('.bcard[data-board=' + board + '] .bgame[data-g=alli]'); await pg.waitForSelector('[data-q=qa-ana]');
    await pg.click('[data-q=qa-ana]');
    await pg.waitForFunction(() => { const D = window.__hc.qx.D(); return D && D.ana && document.getElementById('qBoard'); }, null, { timeout: 20000 });
    ok((await pg.textContent('#hdrName')) !== 'مشاهدة' && !/Watching/.test(await pg.textContent('#hdrName')), 'the analysis board is not called watching in the header');
    ok(await pg.evaluate(b => window.__hc.qx.D().bd === b, bd), bd + ': analysis opens on the team board');
    ok(await pg.evaluate(() => !!document.getElementById('qEv')), bd + ': team bar present in the analysis');
    // play 12 moves for all four armies, always the first legal move of a random pick
    for (let i = 0; i < 12; i++) {
      const u = await pg.evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal ? X.D().game.legal() : []; const g = D.ana ? D.game : D.game; const m = lg[(Math.random() * lg.length) | 0]; return X.uci(m); });
      await pg.evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u);
      await pg.waitForFunction(n => window.__hc.qx.D().game.entries.length === n, i + 1, { timeout: 8000 });
    }
    ok(true, bd + ': 12 moves played in the analysis for the four armies');
    await pg.waitForFunction(() => document.querySelector('#qWrap.hasev') && document.querySelector('#qEvN') && document.querySelector('#qEvN').textContent.trim() !== '' && !document.getElementById('qEv').classList.contains('pend') && document.querySelectorAll('.qab').length > 0, null, { timeout: 60000 }).catch(() => { });
    const ev = await pg.evaluate(() => ({ has: !!document.querySelector('#qWrap.hasev'), n: (document.querySelector('#qEvN') || {}).textContent, pend: document.getElementById('qEv').classList.contains('pend') }));
    ok(ev.has && ev.n && ev.n.trim() !== '', bd + ': the team bar shows a number after the engine ran: ' + JSON.stringify(ev));
    const rows = await pg.evaluate(() => document.querySelectorAll('.qab[data-q=qa-best]').length);
    ok(rows > 0, bd + ': engine lines / best-move rows are shown (' + rows + ')');
    await pg.screenshot({ path: '/home/claude/work/shots/tq-' + bd + '-ana.png', fullPage: true });
    // step back and forward
    await pg.evaluate(() => { const X = window.__hc.qx; const D = X.D(); document.querySelector('[data-q=nav][data-i="0"]') && document.querySelector('[data-q=nav][data-i="0"]').click(); });
    await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => window.__hc.qx.D().idx) === 0, bd + ': stepping back to the start works');
    ok(pg.errs.length === 0, bd + ': no page errors ' + JSON.stringify(pg.errs.slice(0, 2)));
    await pg.context().close();
  }
  // ---------- a finished game: review with the bar, saved game, rating
  const names = ['alice', 'bob', 'carol', 'dave'];
  const bd = 'tc4', code = 'REVTC';
  const p = {}; names.forEach((s, i) => { p[i] = { id: 'u:' + s, name: s[0].toUpperCase() + s.slice(1), k: s, r: 1200 }; });
  db.put('halfchess/quad/' + code, { v: 1, bd, created: Date.now(), tc: { base: 600, inc: 0 }, mv: '', p, go: Date.now() });
  const P = []; for (const n of names) P.push(await newPage(n));
  for (let i = 0; i < 4; i++) await P[i].goto(URL + '#q=' + code);
  for (const x of P) await x.waitForFunction(() => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return D && D.started && document.getElementById('qBoard'); }, null, { timeout: 25000 });
  for (let i = 0; i < 70; i++) {
    const turn = await P[0].evaluate(() => window.__hc.qx.D().game.turn);
    const u = await P[turn].evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); return X.uci(lg[(Math.random() * lg.length) | 0]); });
    await P[turn].evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u);
    await Promise.all(P.map(x => x.waitForFunction(n => window.__hc.qx.D().game.entries.length >= n, i + 1, { timeout: 8000 })));
    if (await P[0].evaluate(() => window.__hc.qx.D().over)) break;
  }
  // bob (red) resigns: his team (blue + red) loses, so green + yellow win
  await P[1].evaluate(() => window.__hc.qx.resign(window.__hc.qx.D())); await P[1].waitForSelector('[data-v=go]'); await P[1].click('[data-v=go]');
  for (const x of P) await x.waitForFunction(() => window.__hc.qx.D().over, null, { timeout: 10000 });
  const rs = await P[2].evaluate(() => { const r = window.__hc.qx.D().result; return { team: r.team, win: r.win }; });
  ok(rs.team === 1 && rs.win.slice().sort().join() === '2,3', 'the resigning team lost, the other won: ' + JSON.stringify(rs));
  await P[2].waitForTimeout(1500);
  // rating: every one of the four has a rank row on quadrank/tc4 and the game is saved in the account
  const rk = db.get('halfchess/quadrank/tc4') || {};
  ok(Object.keys(rk).length === 4, 'four rating rows under quadrank/tc4: ' + Object.keys(rk).join());
  ok(rk.alice && rk.carol && rk.alice.l === 1 && rk.carol.w === 1, 'losers got a loss, winners a win: alice ' + JSON.stringify(rk.alice && { w: rk.alice.w, l: rk.alice.l, r: rk.alice.r }) + ', carol ' + JSON.stringify(rk.carol && { w: rk.carol.w, l: rk.carol.l, r: rk.carol.r }));
  ok(rk.carol && rk.alice && rk.carol.r > 1200 && rk.alice.r < 1200, 'winners gain and losers lose rating');
  const none = x => !x || Object.values(x).every(r => !r.g);
  ok(none(db.get('halfchess/quadrank/tx')) && none(db.get('halfchess/quadrank/tp4')) && none(db.get('halfchess/quadrank/t')) && none(db.get('halfchess/quadrank/c4')), 'no game was counted on the other boards\' ratings');
  const arch = db.get('halfchess/archive/alice') || {};
  ok(Object.keys(arch).length === 1 && /^Q/.test(Object.keys(arch)[0]) && Object.values(arch)[0].bd === 'tc4', 'the game is saved in alice\'s account with its board: ' + JSON.stringify(Object.values(arch)[0] && Object.values(arch)[0].bd));
  // review
  await P[2].click('[data-q=analyse]').catch(async () => { await P[2].evaluate(() => window.__hc.qx.review && window.__hc.qx.review(window.__hc.qx.D())); });
  await P[2].waitForFunction(() => window.__hc.qx.D().rvState === 'done', null, { timeout: 150000 });
  ok(true, 'the review of the finished game ran');
  const ev = await P[2].evaluate(() => ({ has: !!document.querySelector('#qWrap.hasev'), n: (document.querySelector('#qEvN') || {}).textContent, graph: !!document.getElementById('qGraph') }));
  ok(ev.has && ev.graph, 'the review shows the team bar and the graph: ' + JSON.stringify(ev));
  await P[2].screenshot({ path: '/home/claude/work/shots/tq-tc4-review.png', fullPage: true });
  for (const x of P) ok(x.errs.length === 0, 'no page errors ' + JSON.stringify(x.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
