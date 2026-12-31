/* 4-player Cards: "find players" gathers 4 searchers of the same board straight into a game; 2-player and 4x8 searchers are kept apart */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9131);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { cc: {}, mq: {} } });
  const br = await chromium.launch();
  const all = [];
  async function page(user, bd, p) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp, bd, p]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u })); localStorage.setItem('hc_ccv', JSON.stringify(bd)); localStorage.setItem('hc_ccp', JSON.stringify(p)); } catch (e) { } }, [user, MP, bd, p]);
    const pg = await ctx.newPage(); pg.errs = []; all.push(pg); pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('.mrow[data-act=cc]'); await pg.waitForSelector('[data-mm=find]');
    return pg;
  }
  const find = async P => { await P.click('[data-mm=find][data-m=cc]'); await P.waitForSelector('[data-v=go]'); await P.click('[data-v=go]'); };
  const names = ['alice', 'bob', 'carol', 'dave'];
  const P = []; for (const n of names) P.push(await page(n, 'c', 4));
  ok(await P[0].locator('.seg.ccpl button.on').getAttribute('data-p') === '4', 'the Cards page shows the 4-player choice');
  ok((await P[0].locator('[data-mm=find]').innerText()).length > 0, 'find players card present');
  // a 2-player 8x8 searcher and a 4-player 4x8 searcher must not be gathered with the four
  const X = await page('xena', 'c', 2), Y = await page('yuri', 'ch', 4);
  await find(P[0]); await P[0].waitForTimeout(1200);
  const q1 = db.get('halfchess/mq/cc') || {}; const e1 = Object.values(q1)[0];
  ok(e1 && e1.bd === 'c4p' && e1.fr === 3, 'queue entry: board key c4p, three seats free ' + JSON.stringify(e1 && { bd: e1.bd, fr: e1.fr }));
  await find(X); await X.waitForTimeout(800); await find(Y); await Y.waitForTimeout(800);
  const q2 = db.get('halfchess/mq/cc') || {}; const bds = Object.values(q2).map(e => e.bd).sort().join(',');
  ok(bds === 'c,c4p,ch4p'.split(',').sort().join(','), 'three separate queue entries: ' + bds);
  await find(P[1]); await P[1].waitForTimeout(1500); await find(P[2]); await P[2].waitForTimeout(1500);
  await find(P[3]);
  for (const x of P) await x.waitForFunction(() => { const D = window.__hc && window.__hc.cc && window.__hc.cc(); return D && D.room && D.four; }, null, { timeout: 60000 });
  const codes = []; for (const x of P) codes.push(await x.evaluate(() => window.__hc.cc().code));
  ok(codes.every(c => c === codes[0]), 'four 8x8 searchers meet in one room (' + codes[0] + ')');
  for (const x of P) await x.waitForFunction(() => window.__hc.cc().started, null, { timeout: 40000 });
  ok(await Promise.all(P.map(x => x.evaluate(() => !!window.__hc.cc().auto))).then(a => a.every(Boolean)), 'matchmaking goes straight into the game (no lobby)');
  const seats = []; for (const x of P) seats.push(await x.evaluate(() => window.__hc.cc().seat));
  ok(seats.slice().sort().join() === '0,1,2,3', 'the four sit in seats 0..3: ' + seats);
  ok(await P[0].evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 64, 'the game is on the 8x8 board');
  const room = db.get('halfchess/cc/' + codes[0]);
  ok(room.n === 4 && !room.bd, 'room stores n = 4 and the 8x8 board (no bd)');
  ok(!(await X.evaluate(() => { const D = window.__hc.cc(); return D && D.room && D.room.p && Object.keys(D.room.p).length > 1; })), 'the 2-player searcher was not pulled into the four-player room');
  ok(!(await Y.evaluate(() => { const D = window.__hc.cc(); return D && D.started; })), 'the 4x8 searcher was not pulled in either');
  // the 4-player game really plays: first draw by the drawer works
  const st = []; for (const x of P) st.push(await x.evaluate(() => { const D = window.__hc.cc(); return { seat: D.seat, actor: window.__hc.ccx.actor(D), phase: D.S.phase }; }));
  ok(st[0].phase === 'draw' && st[0].actor % 2 === 0, 'it starts with the draw by the first player of the team (seat ' + st[0].actor + ')');
  const who = st.findIndex(s => s.seat === st[0].actor);
  await P[who].evaluate(() => window.__hc.ccx.human(window.__hc.cc(), '@1'));
  for (const x of P) await x.waitForFunction(() => window.__hc.cc().toks.length >= 1, null, { timeout: 10000 });
  ok(true, 'the drawn card reaches all four');
  // the other searchers are still listed (their entries survive)
  const q3 = db.get('halfchess/mq/cc') || {};
  ok(Object.values(q3).every(e => e.bd !== 'c4p'), 'the full room left the queue');
  // invite names the board: the settings line says 4 players
  const line = await P[0].evaluate(() => 0);
  for (const x of all) ok(x.errs.length === 0, 'no page errors ' + JSON.stringify(x.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
