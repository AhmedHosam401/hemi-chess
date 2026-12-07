const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  for (const [name, vp, theme, lang] of [['phone-light', { width: 390, height: 844 }, 'light', 'ar'], ['phone-dark', { width: 390, height: 844 }, 'dark', 'ar'], ['desk-light', { width: 1280, height: 900 }, 'light', 'ar'], ['phone-en-dark', { width: 360, height: 780 }, 'dark', 'en']]) {
    const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, l]) => { try { localStorage.setItem('hc_settings', JSON.stringify({ theme: t, lang: l })); localStorage.setItem('hc_tab', JSON.stringify('modes')); localStorage.setItem('hc_modesview', JSON.stringify('board')); } catch (e) { } }, [theme, lang]);
    const pg = await ctx.newPage();
    await pg.goto(process.env.URL || 'http://localhost:8765/index.html'); await pg.waitForSelector('.bcard');
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: '../shots/' + name + '.png', fullPage: true });
    await ctx.close();
  }
  await br.close();
})();
