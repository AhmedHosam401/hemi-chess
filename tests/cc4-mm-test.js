/* Cards 4x8: "find players" pairs two 4x8 searchers straight into a game (no room screen); an 8x8 searcher is not paired with them */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9104);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { cc: {}, mq: {} } });
  const br = await chromium.launch();
  async function page(user, bd) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp, bd]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u })); localStorage.setItem('hc_ccv', JSON.stringify(bd)); } catch (e) { } }, [user, MP, bd]);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('.mcard[data-act=cc]'); await pg.waitForSelector('[data-mm=find]');
    return pg;
  }
  const A = await page('alice', 'ch'), B = await page('bob', 'ch'), C = await page('carol', 'c');
  const find = async P => { await P.click('[data-mm=find][data-m=cc]'); await P.waitForSelector('[data-v=go]'); await P.click('[data-v=go]'); };
  await find(A); await A.waitForTimeout(1500); await find(B);
  for (const P of [A, B]) await P.waitForFunction(() => { const D = window.__hc && window.__hc.cc && window.__hc.cc(); return D && D.room && D.bd === 'ch'; }, null, { timeout: 60000 });
  const [ca, cb] = [await A.evaluate(() => window.__hc.cc().code), await B.evaluate(() => window.__hc.cc().code)];
  ok(ca === cb, 'both 4x8 searchers meet in one room (' + ca + ')');
  await A.waitForFunction(() => window.__hc.cc().started, null, { timeout: 30000 }); await B.waitForFunction(() => window.__hc.cc().started, null, { timeout: 30000 });
  ok(await A.evaluate(() => !!window.__hc.cc().auto) && await B.evaluate(() => !!window.__hc.cc().auto), 'matchmaking goes straight into the game (auto start, no lobby)');
  ok(await A.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 32, 'the matched game is on the 4x8 board');
  ok(db.get('halfchess/cc/' + ca + '/bd') === 'ch', 'room stores bd=ch');
  // the 8x8 searcher is not matched with a 4x8 one
  await find(C); await C.waitForTimeout(6000);
  ok(await C.evaluate(() => { const D = window.__hc.cc(); return !D || D.bd !== 'ch'; }), 'an 8x8 searcher is not paired with the 4x8 room');
  for (const P of [A, B, C]) ok(P.errs.length === 0, 'no page errors ' + JSON.stringify(P.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
