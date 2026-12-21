const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9990'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); } catch (e) { } });
  const pg = await ctx.newPage(); await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: '/home/claude/work/shots12/desk-home.png' });
  await br.close();
})();
