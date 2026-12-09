/* Alliance on the big boards: opened from a board card, "find players" pairs four searchers on the same board straight into a game; searchers on other boards are not paired; a room with computers on the pinwheel board plays */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9121);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { quad: {}, mq: {} } });
  const br = await chromium.launch();
  async function page(user, board, g) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
    await pg.click('.bcard[data-board=' + board + '] .bgame[data-g=' + g + ']'); await pg.waitForSelector('[data-mm=find]');
    return pg;
  }
  const names = ['alice', 'bob', 'carol', 'dave'];
  const P = []; for (const n of names) P.push(await page(n, 'x', 'alli'));
  const E = await page('erin', 'c4', 'alli'), F = await page('frank', 'x', 'quad');
  ok((await P[0].locator('.seg.ccbd button.on').getAttribute('data-b')) === 'tx', 'opening Alliance from the 14x14 card selects the tx board');
  ok((await E.locator('.seg.ccbd button.on').getAttribute('data-b')) === 'tc4', 'opening Alliance from the junction card selects tc4');
  ok((await P[0].locator('.dtile').innerText()).indexOf('14×14') >= 0, 'rating tile names the 14x14 board');
  await P[0].screenshot({ path: '/home/claude/work/shots/tq-menu-390.png', fullPage: true });
  await P[0].reload(); await P[0].waitForSelector('.seg.ccbd');
  ok((await P[0].locator('.seg.ccbd button.on').getAttribute('data-b')) === 'tx', 'refresh keeps the Alliance page and its board');
  await P[0].click('[data-d=back]'); await P[0].waitForSelector('[data-act=mview]');
  ok(true, 'back from a directly opened page returns to the Modes tab');
  await P[0].click('[data-act=mview][data-k=board]').catch(() => { }); await P[0].click('.bcard[data-board=x] .bgame[data-g=alli]'); await P[0].waitForSelector('[data-mm=find]');
  const find = async Q => { await Q.click('[data-mm=find][data-m=quad]'); await Q.waitForSelector('[data-v=go]'); await Q.click('[data-v=go]'); };
  await find(P[0]); await P[0].waitForTimeout(1200);
  const q = db.get('halfchess/mq/quad'); const qe = q && Object.values(q)[0];
  ok(qe && qe.bd === 'tx' && qe.fr === 3, 'queue entry is for the Alliance 14x14 board (bd=tx, 3 seats free): ' + JSON.stringify(qe && { bd: qe.bd, fr: qe.fr }));
  for (let i = 1; i < 4; i++) { await find(P[i]); await P[i].waitForTimeout(1200); }
  for (const Q of P) await Q.waitForFunction(() => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return D && D.room && D.bd === 'tx'; }, null, { timeout: 60000 });
  const codes = []; for (const Q of P) codes.push(await Q.evaluate(() => window.__hc.qx.D().code));
  ok(new Set(codes).size === 1, 'the four searchers meet in one room (' + codes[0] + ')');
  for (const Q of P) await Q.waitForFunction(() => window.__hc.qx.D().started && document.getElementById('qBoard'), null, { timeout: 40000 });
  ok(await P[0].evaluate(() => !!window.__hc.qx.D().auto), 'matchmaking goes straight into the game (no lobby)');
  const room = db.get('halfchess/quad/' + codes[0]);
  ok(room.bd === 'tx' && [0, 1, 2, 3].every(i => room.p[i]), 'room is on tx with four humans: ' + JSON.stringify({ bd: room.bd }));
  await P[1].screenshot({ path: '/home/claude/work/shots/tq-mm-390.png' });
  // one move each way reaches everybody
  const turn = await P[0].evaluate(() => window.__hc.qx.D().game.turn);
  const who = P.findIndex((Q, i) => i === turn);
  const u = await P[who].evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); return X.uci(lg[0]); });
  await P[who].evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), u);
  for (const Q of P) await Q.waitForFunction(() => window.__hc.qx.D().game.entries.length === 1, null, { timeout: 8000 });
  ok(true, 'a move in the matched game reaches all four players');
  // a searcher on the junction board and one on the FFA board are not matched into this room
  await find(E); await find(F).catch(() => { });
  await E.waitForTimeout(6000);
  ok(await E.evaluate(() => { const D = window.__hc.qx.D(); return !D || D.bd !== 'tx'; }), 'a junction-board searcher is not paired with the tx room');
  ok(await F.evaluate(() => { const D = window.__hc.qx.D(); return !D || D.bd !== 'tx'; }), 'a free-for-all 14x14 searcher is not paired with the Alliance tx room');
  const q2 = db.get('halfchess/mq/quad') || {}; const bds = Object.values(q2).map(e => e.bd).sort();
  ok(bds.includes('tc4') && bds.includes('x'), 'the two other searches wait in the queue on their own boards: ' + bds.join());
  // ---------- host with computers on the pinwheel board
  const H = await page('gina', 'p4', 'alli');
  ok((await H.locator('.seg.ccbd button.on').getAttribute('data-b')) === 'tp4', 'Alliance from the pinwheel card selects tp4');
  await H.click('[data-q=create]'); await H.waitForSelector('[data-v=go]'); await H.click('[data-v=go]');
  await H.waitForSelector('[data-q=botfill]', { timeout: 15000 });
  const hcode = await H.evaluate(() => window.__hc.qx.D().code);
  ok(db.get('halfchess/quad/' + hcode + '/bd') === 'tp4', 'the new room is on tp4');
  await H.screenshot({ path: '/home/claude/work/shots/tq-lobby-390.png', fullPage: true });
  await H.click('[data-q=botfill]'); await H.waitForSelector('[data-v=go]'); await H.click('[data-v=go]');
  await H.waitForFunction(() => !document.querySelector('[data-q=start][disabled]') && document.querySelector('[data-q=start]'), null, { timeout: 15000 });
  ok([1, 2, 3].every(i => /^bot:/.test(db.get('halfchess/quad/' + hcode + '/p/' + i + '/id'))), 'the three empty seats are computers');
  await H.click('[data-q=start]');
  await H.waitForFunction(() => window.__hc.qx.D().started && document.getElementById('qBoard'), null, { timeout: 20000 });
  const mv = await H.evaluate(() => { const X = window.__hc.qx, D = X.D(), lg = D.game.legal(); return { u: X.uci(lg[0]), turn: D.game.turn }; });
  ok(mv.turn === 0, 'the human host (blue) moves first');
  await H.evaluate(u => window.__hc.qx.human(window.__hc.qx.D(), u), mv.u);
  await H.waitForFunction(() => window.__hc.qx.D().game.entries.length >= 4, null, { timeout: 90000 });
  ok(true, 'the computers (green, red, yellow) answered: ' + await H.evaluate(() => window.__hc.qx.D().game.entries.length) + ' moves');
  await H.screenshot({ path: '/home/claude/work/shots/tq-bots-390.png' });
  for (const Q of [...P, E, F, H]) ok(Q.errs.length === 0, 'no page errors ' + JSON.stringify(Q.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
