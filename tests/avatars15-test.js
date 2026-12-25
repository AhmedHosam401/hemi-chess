/* the account picture replaces the grey horse for a signed-in player; the horse stays for a guest */
const { chromium } = require('playwright');
const fs = require('fs');
const PH = fs.readFileSync(__dirname + '/photo.txt', 'utf8');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch();
  for (const signed of [true, false]) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([signed, PH]) => { window.__HC_DB = 'http://localhost:9197'; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'dark', lang: 'ar' })); if (signed) localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed', photo: PH, stats: {} })); }, [signed, PH]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.varFns, null, { timeout: 15000 });
    const has = async (sel) => pg.$$eval(sel, x => x.length > 0);
    const tag = signed ? 'in' : 'out';
    ok(await has(signed ? '#btnAcct img.avimg' : '#btnAcct svg.avh') , tag + ': header ' + (signed ? 'picture' : 'horse'));
    await pg.click('#bnav [data-tab=more]'); await pg.waitForTimeout(300);
    if (signed) ok(await has('#home .plcard .pav img'), 'in: picture on the «المزيد» card');
    await pg.screenshot({ path: '/home/claude/work/shots15/more-' + tag + '.png' });
    await pg.click('#home [data-act=go-me]'); await pg.waitForTimeout(300);
    if (signed) ok(await has('#home .acardw .mi.av img.avimg'), 'in: picture on the account page');
    await pg.click('#bnav [data-tab=play]'); await pg.waitForTimeout(300);
    await pg.screenshot({ path: '/home/claude/work/shots15/home-' + tag + '.png' });
    await pg.evaluate(() => window.__hc.varFns.openReview({ id: 5, ts: Date.now(), mode: 'cpu', level: 3, names: { w: 'Ahmed', b: 'Computer' }, me: 1, moves: ['e2e4', 'e7e5'], result: '*', reason: 'none', tc: null, review: null }));
    await pg.waitForTimeout(1200);
    const bars = await pg.$$eval('#game .pbar .pav', x => x.map(e => e.querySelector('img') ? 'img' : 'horse'));
    ok(signed ? bars.filter(b => b === 'img').length === 1 : bars.every(b => b === 'horse'), tag + ': saved game, my strip ' + bars.join(','));
    await pg.screenshot({ path: '/home/claude/work/shots15/game-' + tag + '.png' });
    await ctx.close();
  }
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
