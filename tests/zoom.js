const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_tab', JSON.stringify('modes')); localStorage.setItem('hc_modesview', JSON.stringify('board')); } catch (e) { } });
  const pg = await ctx.newPage();
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('.bcard'); await pg.waitForTimeout(300);
  console.log(JSON.stringify(await pg.$$eval('.bcard .bti b', e => e.map(x => x.textContent))));
  const el = await pg.$('.bcard[data-board=h]'); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: '../shots/h-card.png' });
  const vs = await pg.$('.bcard[data-board=f]'); await vs.screenshot({ path: '../shots/f-card.png' });
  await br.close();
})();
