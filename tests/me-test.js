/* «حسابي» is the same page as a player's profile; my card opens it; account settings are one tap further */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9175), THEME = process.env.THEME || 'dark';
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const now = Date.now(), DAY = 864e5, arc = {};
  for (let i = 0; i < 6; i++) arc['A' + (100 + i)] = { ts: now - (i + 1) * DAY, k: 'on', w: 'Alice', b: 'Sara', r: i % 3 ? '1-0' : '0-1', c: 1, why: 'resign', mv: 'e2e3 e7e6', o: 'sara', d: i % 3 ? 9 : -7, tc: { base: 180, inc: 2 } };
  const db = await mock.create(MP, { halfchess: { users: { alice: { name: 'Alice', created: now - 40 * DAY, stats: { w: 4, d: 0, l: 2 } }, sara: { name: 'Sara', created: now - 90 * DAY } }, rank: { blitz: { alice: { n: 'Alice', r: 1233, g: 6, p: 1240, w: 4, d: 0, l: 2 } } }, archive: { alice: arc }, friends: { alice: { sara: { n: 'Sara', ts: now } } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() - 40 * 864e5 })); }, [MP, THEME]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc, null, { timeout: 15000 }); await pg.waitForTimeout(700);
  const htab = () => pg.$eval('#home', e => e.dataset.htab);
  const dlg = () => pg.evaluate(() => document.querySelector('#dlg').open ? document.querySelector('#dlg h2').textContent : null);

  await pg.click('#bnav [data-tab=more]'); await pg.click('#home .plcard'); await pg.waitForSelector('#mePf .gm', { timeout: 10000 }); await pg.waitForTimeout(500);
  ok(await htab() === 'me' && await dlg() === null, 'my card opens «حسابي» as a page');
  ok(await pg.$$eval('#mePf .pfrc', c => c.length) === 4 && !!await pg.$('#mePf .pfrc.blitz .pfsp.up'), 'rating cards with a line');
  ok(!await pg.$('#home .rtiles') && !await pg.$('#home .acardw'), 'the old tiles and card are gone');
  ok(!!await pg.$('#mePf [data-pf=edit]') && !!await pg.$('#home [data-act=rank]') && !!await pg.$('#home [data-act=settings]'), 'edit, ranking and settings are reachable');
  ok(await pg.$$eval('#mePf .gm', r => r.length) === 5, 'five recent games');
  await pg.screenshot({ path: '/home/claude/work/shots12/me-' + THEME + '.png' });

  await pg.click('#mePf .pfmorebtn'); await pg.waitForTimeout(500);
  ok(await pg.$$eval('#mePf .gm', r => r.length) === 6, 'show more works inside the page');
  await pg.click('#mePf #sgPfb button[data-k=f]'); await pg.waitForTimeout(300);
  ok(await pg.$$eval('#mePf .pfrc.none', c => c.length) === 4, 'the 8×8 switch works');

  await pg.click('#mePf [data-pf=edit]'); await pg.waitForTimeout(400);
  ok(await dlg() === 'إعدادات الحساب' && !await pg.$('#dlg .rtile'), 'account settings, without the old rating tiles: ' + await dlg());
  ok(!!await pg.$('#dlg #acPhoto') && !!await pg.$('#dlg [data-v=out]'), 'photo and sign out are there');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);

  await pg.waitForSelector('#mePf .fcard', { timeout: 8000 }); await pg.click('#mePf .fcard b'); await pg.waitForTimeout(900);
  ok(await dlg() === 'بروفايل اللاعب', 'a friend card opens that profile: ' + await dlg());
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
  ok(await dlg() === null && await htab() === 'me', 'and closing it returns to my page');

  /* a match row opens the review */
  await pg.click('#mePf .gm[data-i="0"] .gnm'); await pg.waitForTimeout(900);
  ok(await pg.evaluate(() => !!window.__hc.S() && !!window.__hc.S().rec), 'a row opens the game');
  await br.close(); db.close && db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
