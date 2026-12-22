const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION/.test(m.text())) errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]');
  for (const t of ['games', 'friends', 'me']) { await pg.click('#bnav [data-tab=more]'); await pg.click('#home [data-act=go-' + t + ']'); await pg.waitForTimeout(250); }
  for (const t of ['pz', 'learn', 'modes', 'play']) { await pg.click('#bnav [data-tab=' + t + ']'); await pg.waitForTimeout(250); }
  await pg.click('#bnav [data-tab=modes]'); await pg.click('.mcard[data-act=cc]'); await pg.waitForTimeout(300); await pg.click('[data-d=back]');
  await pg.waitForSelector('#home:not([hidden])');
  console.log('tabs/cc smoke errors:', errs.length, errs.slice(0, 3));
  await br.close(); process.exit(errs.length ? 1 : 0);
})();
