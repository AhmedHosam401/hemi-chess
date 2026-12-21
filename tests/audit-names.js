const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
(async () => {
  const db = await mock.create(9096, { halfchess: { duo: {}, rooms: {} } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9096'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed Hossam Eldin' })); } catch (e) { } });
  const pg = await ctx.newPage();
  await pg.goto(URL); await pg.waitForTimeout(1800);
  await pg.evaluate(() => window.__hc.startPuzzle(0, 'f')); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: '/home/claude/work/shots12/audit-cpu.png' });
  const txt = await pg.evaluate(() => [...document.querySelectorAll('.pbar, .pl, .player, [class*=pbar], [class*=pcard]')].map(e => e.className + ' :: ' + e.textContent.replace(/\s+/g, ' ').trim()).slice(0, 8));
  console.log(txt.join('\n'));
  await br.close(); await db.close();
})();
