const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  for (const w of [360, 700, 900, 1280, 1600]) {
    const ctx = await br.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); } catch (e) { } });
    const pg = await ctx.newPage(); await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
    const m = await pg.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return Math.round(b.width) + 'x' + Math.round(b.height); }; return { top: r('.top'), logo: r('.top .logo, .top .brand, .top img'), main: r('#home, main'), bnav: r('#bnav'), tab: getComputedStyle(document.querySelector('.top')).height }; });
    console.log(w, JSON.stringify(m)); await ctx.close();
  }
  await br.close();
})();
