const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); localStorage.setItem('hc_ccv', JSON.stringify('ch')); } catch (e) { } });
  const pg = await ctx.newPage(); await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]');
  await pg.click('#bnav [data-tab=modes]'); await pg.click('.mcard[data-act=cc]'); await pg.waitForSelector('.seg.ccbd'); await pg.waitForTimeout(500);
  await pg.screenshot({ path: '/home/claude/work/shots/cc4-menu.png', clip: { x: 0, y: 60, width: 390, height: 220 } }); await br.close();
})();
