const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const db = await mock.create(9176, { halfchess: { users: { alice: { name: 'Alice' } }, quad: {}, mq: {} } });
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9176'; localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); });
  const pg = await ctx.newPage();
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
  await pg.click('.bcard[data-board=f] .bgame[data-g=alli]'); await pg.waitForSelector('[data-mm=find]'); await pg.waitForTimeout(600);
  const r = await pg.evaluate(() => { const out = []; document.querySelectorAll('#duoMenu *, #duo, #duoMenu, .top *').forEach(e => { const b = e.getBoundingClientRect(); if (b.right > 362 || b.left < -2) out.push((e.id ? '#' + e.id : '') + '.' + (e.className && e.className.baseVal === undefined ? e.className : '') + ' ' + e.tagName + ' ' + Math.round(b.left) + '..' + Math.round(b.right)); }); return { sw: document.documentElement.scrollWidth, out: out.slice(0, 14) }; });
  console.log(JSON.stringify(r, null, 1)); await br.close(); process.exit(0);
})();
