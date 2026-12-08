/* Hand & Brain: opened from a board card, "find players" pairs four searchers on the same board straight into a game; a searcher on the other board is not paired */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9112);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { duo: {}, mq: {} } });
  const br = await chromium.launch();
  async function page(user, board) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
    await pg.click('.bcard[data-board=' + board + '] .bgame[data-g=hb]'); await pg.waitForSelector('[data-mm=find]');
    return pg;
  }
  const names = ['alice', 'bob', 'carol', 'dave'];
  const P = []; for (const n of names) P.push(await page(n, 'h'));
  const E = await page('erin', 'f');
  ok((await P[0].locator('.seg.ccbd button.on').getAttribute('data-v')) === 'h', 'opening Hand & Brain from the 4x8 card selects the 4x8 board');
  ok((await P[0].locator('.dtile').innerText()).indexOf('4×8') >= 0, 'rating tile names the 4x8 board');
  await P[0].screenshot({ path: '/home/claude/work/shots/hb-menu-390.png', fullPage: true });
  await P[0].reload(); await P[0].waitForSelector('.seg.ccbd');
  ok((await P[0].locator('.seg.ccbd button.on').getAttribute('data-v')) === 'h', 'refresh keeps the Hand & Brain page and its board');
  await P[0].click('[data-d=back]'); await P[0].waitForSelector('[data-act=mview]');
  ok(true, 'back from a directly opened page returns to the Modes tab');
  await P[0].click('[data-act=mview][data-k=board]').catch(() => { }); await P[0].click('.bcard[data-board=h] .bgame[data-g=hb]'); await P[0].waitForSelector('[data-mm=find]');
  const find = async Q => { await Q.click('[data-mm=find][data-m=duo]'); await Q.waitForSelector('[data-v=go]'); ok(await Q.locator('#sgMmN').count() === 0, 'the search dialog has no player-count choice'); await Q.click('[data-v=go]'); };
  await find(P[0]); await P[0].waitForTimeout(1200);
  const q = db.get('halfchess/mq/duo'); const qe = q && Object.values(q)[0];
  ok(qe && qe.bd === 'bh' && qe.fr === 3, 'queue entry is for Hand & Brain on 4x8 (bd=bh, 3 seats free): ' + JSON.stringify(qe && { bd: qe.bd, fr: qe.fr }));
  for (let i = 1; i < 4; i++) { await find(P[i]); await P[i].waitForTimeout(1200); }
  for (const Q of P) await Q.waitForFunction(() => { const D = window.__hc && window.__hc.duo && window.__hc.duo(); return D && D.room && D.room.hb; }, null, { timeout: 60000 });
  const codes = []; for (const Q of P) codes.push(await Q.evaluate(() => window.__hc.duo().code));
  ok(new Set(codes).size === 1, 'the four searchers meet in one room (' + codes[0] + ')');
  for (const Q of P) await Q.waitForFunction(() => window.__hc.duo().started && document.getElementById('hbBar'), null, { timeout: 40000 });
  ok(await P[0].evaluate(() => !!window.__hc.duo().auto), 'matchmaking goes straight into the game (no lobby)');
  const room = db.get('halfchess/duo/' + codes[0]);
  ok(room.hb === true && room.bd === 'h' && room.n === 4 && room.k === 1, 'room is hb, 4x8, 4 players, 1 move each: ' + JSON.stringify({ hb: room.hb, bd: room.bd, n: room.n, k: room.k }));
  ok([0, 1, 2, 3].map(i => room.p[i].t).join('') === '1122', 'fixed teams by seat: ' + [0, 1, 2, 3].map(i => room.p[i].t).join(''));
  ok(await P[0].evaluate(() => document.querySelectorAll('#duoBoard .sq, #dBoard .sq').length) === 32, 'the game is on the 4x8 board');
  await P[1].screenshot({ path: '/home/claude/work/shots/hb-mm-390.png' });
  await E.click('[data-mm=find][data-m=duo]'); await E.waitForSelector('[data-v=go]'); await E.click('[data-v=go]'); await E.waitForTimeout(5000);
  ok(await E.evaluate(() => { const D = window.__hc.duo(); return !D || !D.room || D.room.bd !== 'h'; }), 'a searcher on the 8x8 board is not paired with the 4x8 room');
  for (const Q of [...P, E]) ok(Q.errs.length === 0, 'no page errors ' + JSON.stringify(Q.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
