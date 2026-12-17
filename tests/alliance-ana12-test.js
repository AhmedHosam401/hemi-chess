/* 12 Dec design: the analysis screen of the 8x8 alliance board - the empty board and a finished game */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const now = Date.now();
  const pm = (id, name, r) => ({ id: 'u:' + id, name, k: id, r });
  const MV = 'b2b4 b7b6 f2f4 g8f6 c2c4 d7d6 h2h4 e8d7 b1c3 d8e8 g1f3 f6g4 c4c5 b6c5 h1h2 h7h5 a1b1 c5c4 e2e3 g4h6 c3e4 c8b7 f3d4 g7g6 e4d6 c7d6 g2g3 e7e6 b1a1 b7e4 e1e2 f8e7 a2a3 e4c2 f1h3 g6g5 d1e1 c2d1 e2d1 g5g4 e1f2 b8c6 d1e1 g4h3 !0d';
  const room = { v: 1, bd: 't', created: now - 99999, tc: { base: 300, inc: 0 }, go: now - 60000, res: { w: -1, why: 'agreed' }, mv: MV, t: Object.fromEntries(Array.from({ length: 44 }, (_, i) => [i, now - 59000 + i * 1200])), p: { 0: pm('tester', 'Tester', 1380), 1: pm('sara', 'Sara', 1390), 2: pm('mohamed', 'Mohamed', 1425), 3: pm('youssef', 'Youssef', 1350) } };
  const db = await mock.create(9099, { halfchess: { quad: { AL8O: room }, duo: {}, rooms: {} } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9099'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); localStorage.setItem('hc_anabar', '1'); } catch (e) { } });
  let pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
  const R = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.top * 10) / 10 }; }, sel);
  const txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);

  // ---- a finished game ----
  await pg.goto(URL + '#q=AL8O'); await pg.waitForTimeout(2500);
  ok(await pg.evaluate(() => { const D = window.__hc.qx.D(); return !!D && D.over && D.bd === 't'; }), 'the finished game opened');
  ok(await pg.evaluate(() => !document.querySelector('#qWrap.ana12') && !document.querySelector('#qWrap.rvscr')) && await pg.$('#qRail [data-q=qrev]') !== null && await pg.$('#qRail [data-q=analyse]') === null, 'the game-end screen offers the review, not the analysis');
  await pg.click('#qRail [data-q=qrev]'); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.rvscr') && !document.querySelector('#qReview').hidden && getComputedStyle(document.querySelector('#qWrap > .qcol')).display === 'none'), 'the review opens on its own long screen (no board)');
  ok(await txt('#duoGame .dtitle b') === 'المراجعة', 'review screen title');
  ok(await pg.evaluate(() => ['running', 'done'].includes(window.__hc.qx.D().rvState)), 'the review starts by itself');
  await pg.click('#qReview [data-q=qrvana]'); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.ana12')), 'analysis class on');
  ok(await txt('#duoGame .dtitle b') === 'تحليل التحالف', 'title «تحليل التحالف»');
  ok(/8×8/.test(await txt('#duoGame .dtitle span')), 'sub-title shows the board');
  ok(await pg.evaluate(() => !document.querySelector('#qBanners .bn.over') && document.querySelector('#qPlayers').hidden), 'no result banner / table on the analysis screen');
  ok(await pg.evaluate(() => !document.querySelector('#qWrap.rvscr') && document.querySelector('#qReview').hidden), 'no review card on the analysis screen');
  const tools = await pg.evaluate(() => [...document.querySelectorAll('#qRail .rb')].map(b => b.getAttribute('data-q')));
  ok(tools.join() === 'rot,view,qa-tog,qa-edit,qa-undo,qa-rvgo', 'tools right-to-left: ' + tools.join());
  ok(await pg.evaluate(() => document.querySelector('[data-q=qa-undo]').disabled), 'take back disabled outside a side line');
  const bo = await R('#qBoard'), nav = await R('#qNav'), rail = await R('#qRail');
  ok(Math.abs(bo.w - 328) <= 1, 'board 328: ' + bo.w);
  ok(Math.abs(nav.w - 345) <= 1 && Math.abs(rail.w - 345) <= 1, 'content 345: nav ' + nav.w + ' tools ' + rail.w);
  ok(Math.abs(nav.h - 32) <= 1, 'nav height 32: ' + nav.h);
  const act = await pg.evaluate(() => ({ cards: document.querySelectorAll('.acard.on').length, runs: document.querySelectorAll('.acard .clk.run').length, base: [...document.querySelectorAll('.acard .clk')].map(c => c.textContent.trim()).join() }));
  ok(act.cards === 1 && act.runs === 1 && act.base === '5:00,5:00,5:00,5:00', 'one active card with its clock lit, all clocks show the starting time: ' + JSON.stringify(act));
  // best moves arrive (stepping forward one position)
  await pg.click('#qNav [aria-label=next]'); await pg.waitForTimeout(300);
  await pg.waitForFunction(() => document.querySelectorAll('#qAnaBox .qab').length > 0, null, { timeout: 40000 }).catch(() => { });
  ok(await pg.evaluate(() => !!document.querySelector('#qAnaBox .atl') && document.querySelectorAll('#qAnaBox .qab').length > 0), 'best-moves box with the engine rows');
  ok(await pg.evaluate(() => document.querySelector('#qWrap').classList.contains('hasev')), 'the team bar is on');
  { const a = await R('#qRail'), m = await R('#duoGame .qmvp'), b = await R('#qAnaBox'); ok(a.y < m.y && m.y < b.y, 'order: tools / moves / best moves'); }
  // a side line from the engine's first row, take back twice
  await pg.click('#qAnaBox .qab'); await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => !!window.__hc.qx.D().vr), 'a tapped row opens a side line');
  ok(await pg.evaluate(() => !document.querySelector('[data-q=qa-undo]').disabled), 'take back enabled in the side line');
  await pg.click('[data-q=qa-undo]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => { const D = window.__hc.qx.D(); return !!D.vr && D.game.entries.length === D.vr.idx; }), 'first take back removes the tried move (still on the side line)');
  await pg.click('[data-q=qa-undo]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !window.__hc.qx.D().vr && document.querySelector('[data-q=qa-undo]').disabled), 'second take back returns to the game');
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.ana12')), 'still on the analysis screen after leaving the side line');
  // analysis off / on
  await pg.click('[data-q=qa-tog]'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.querySelector('#qAnaBox').hidden && !document.querySelector('#qWrap').classList.contains('hasev')), 'analysis off hides the box and the bar');
  await pg.click('[data-q=qa-tog]'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => !document.querySelector('#qAnaBox').hidden), 'analysis on again');
  // the review finishes in the background; the tool «المراجعة» returns to the long review screen
  await pg.waitForFunction(() => { const D = window.__hc.qx.D(); return D && D.rvState === 'done'; }, null, { timeout: 240000 }).catch(() => console.log('review did not finish'));
  await pg.waitForTimeout(300);
  await pg.click('[data-q=qa-rvgo]'); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.rvscr') && !document.querySelector('#qWrap.ana12') && document.querySelectorAll('#qReview .rvr').length === 10 && document.querySelectorAll('#qReview .rvp').length === 4 && !!document.querySelector('#qReview .rvgo')), '«المراجعة» -> review screen: 4 players, the table of 10 classes, the green button');
  ok(await pg.evaluate(() => { const r = document.querySelector('#qReview').getBoundingClientRect(); return r.right <= 360.5 && r.left >= -0.5 && document.documentElement.scrollWidth <= 360; }), 'the review card fits 360');
  await pg.click('#qReview [data-q=qrvana]'); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.ana12') && window.__hc.qx.D().idx === 0), 'the button leads to the analysis, at the start of the game');
  // back arrow: analysis -> review -> the game
  await pg.click('#duoGame [data-d=back]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !document.querySelector('#qWrap.ana12') && !!document.querySelector('#qWrap.rvscr') && !!window.__hc.qx.D()), 'back from the analysis goes up to the review screen');
  await pg.click('#duoGame [data-d=back]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !document.querySelector('#qWrap.rvscr') && !!window.__hc.qx.D()), 'back from the review stays in the game');
  ok(await txt('#duoGame .dtitle b') !== 'تحليل التحالف' && await pg.evaluate(() => !!document.querySelector('#qBanners .bn.over')), 'the game-end screen is back with its banner');
  ok(pg.errs.length === 0, 'no page errors' + (pg.errs.length ? ' ' + pg.errs.slice(0, 2).join(' | ') : ''));

  // ---- the empty analysis board ----
  const ctx2 = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx2.addInitScript(() => { window.__HC_DB = 'http://localhost:9099'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); localStorage.setItem('hc_anabar', '1'); } catch (e) { } });
  const pg2 = await ctx2.newPage(); pg2.errs = []; pg2.on('pageerror', e => pg2.errs.push(String(e)));
  const pgOld = pg; pg = pg2;
  await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]');
  await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]'); await pg.click('.bcard[data-board=f] .bgame[data-g=alli]');
  await pg.waitForSelector('[data-q=qa-ana]'); await pg.click('[data-q=qa-ana]');
  await pg.waitForFunction(() => { const D = window.__hc.qx.D(); return D && D.ana && document.getElementById('qBoard'); }, null, { timeout: 20000 });
  ok(await pg.evaluate(() => !!document.querySelector('#qWrap.ana12.al12')), 'empty analysis: analysis class');
  ok(await txt('#duoGame .dtitle b') === 'تحليل التحالف', 'empty analysis: title');
  const t2 = await pg.evaluate(() => [...document.querySelectorAll('#qRail .rb')].map(b => b.getAttribute('data-q')));
  ok(t2.join() === 'rot,view,qa-tog,qa-edit,qa-undo,qa-new', 'empty analysis tools: ' + t2.join());
  const u = await pg.evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); return X.uci(lg[0]); });
  await pg.evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => window.__hc.qx.D().game.entries.length === 1 && !document.querySelector('[data-q=qa-undo]').disabled), 'a move is played, take back enabled');
  await pg.click('[data-q=qa-undo]'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => window.__hc.qx.D().game.entries.length === 0), 'take back removes it');
  ok(pg.errs.length === 0, 'no page errors (empty board)' + (pg.errs.length ? ' ' + pg.errs.slice(0, 2).join(' | ') : ''));
  await br.close(); db.close();
  console.log(fails ? ('FAILED ' + fails) : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
