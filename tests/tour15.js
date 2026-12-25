/* colour tour: walk the main screens in light and dark, one picture each */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const now = Date.now();
  const db = await mock.create(9198, { halfchess: { users: { tester: { name: 'Tester', created: now } }, quad: {}, mq: {} } });
  const br = await chromium.launch();
  for (const theme of ['light', 'dark']) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.addInitScript(th => { window.__HC_DB = 'http://localhost:9198'; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); }, theme);
    await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort()); const pg = await ctx.newPage(); pg.setDefaultTimeout(6000); pg.on('pageerror', e => console.log('ERR', String(e)));
    const shot = async n => { await pg.waitForTimeout(500); await pg.screenshot({ path: '/home/claude/work/shots15/t-' + theme + '-' + n + '.png' }); };
    const home = async () => { await pg.evaluate(() => localStorage.removeItem('hc_view')).catch(() => {}); await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.waitForTimeout(400); };
    const step = async (n, f) => { try { await home(); await f(); await shot(n); } catch (e) { console.log(theme, n, 'FAIL', String(e).split('\n')[0]); } };
    await step('home', async () => {});
    await step('modes', async () => pg.click('#bnav [data-tab=modes]'));
    await step('pz', async () => pg.click('#bnav [data-tab=pz]'));
    await step('learn', async () => pg.click('#bnav [data-tab=learn]'));
    await step('more', async () => pg.click('#bnav [data-tab=more]'));
    await step('settings', async () => { await pg.click('#bnav [data-tab=more]'); await pg.click('#home [data-act=settings]'); });
    await step('account', async () => { await pg.click('#bnav [data-tab=more]'); await pg.click('#btnAcct'); });
    await step('play', async () => pg.click('text=العب >> visible=true'));
    for (const g of ['duo', 'quad', 'cc', 'alli', 'hb', 'duel']) await step('menu-' + g, async () => { await pg.click('#bnav [data-tab=modes]'); await pg.click('#home [data-act=' + g + ']', { timeout: 3000 }); });
    await step('boarddlg', async () => { await pg.locator('#hsize').click({ delay: 800 }); });
    await ctx.close();
  }
  await br.close(); process.exit(0);
})();
