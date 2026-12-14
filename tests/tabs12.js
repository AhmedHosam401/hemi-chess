const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const db = await mock.create(9151, { halfchess: {} });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9151'; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } catch (e) { } });
  const pg = await ctx.newPage();
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.waitForTimeout(1200);
  for (const t of ['play', 'modes', 'games', 'friends', 'me']) { await pg.click('#bnav [data-tab=' + t + ']'); await pg.waitForTimeout(500); await pg.screenshot({ path: '/home/claude/work/shots12/cur-tab-' + t + '.png', fullPage: true }); }
  await br.close(); process.exit(0);
})();
