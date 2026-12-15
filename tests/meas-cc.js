const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const MP = 9157, now = Date.now();
  const db = await mock.create(MP, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, t) => ({ id: 'u:' + id, name, k: id, r, t });
  db.put('halfchess/cc/C4', { v: 2, created: now - 99999, seed: 78, sw: 1, n: 4, bd: 'ch', tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: { 0: pm('ahmed', 'Ahmed', 1380, 1), 1: pm('sara', 'Sara', 1390, 1), 2: pm('mohamed', 'Mohamed', 1425, 2), 3: pm('youssef', 'Youssef', 1350, 2) } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'ahmed' })); }, [MP]);
  const pg = await ctx.newPage();
  await pg.goto('http://localhost:8765/index.html#c=C4'); await pg.waitForSelector('#cBoard .sq', { timeout: 15000 }); await pg.waitForTimeout(800);
  const r = await pg.evaluate(() => { const o = {}; for (const s of ['#cTop', '#cTopS', '#cBoard', '#cBotS', '#cBot', '#cRail', '.mvcol', '#cDrawT', '#cDrawB', '#cMoves', '#cTable', '#ccWrap']) { const e = document.querySelector(s); if (!e) { o[s] = null; continue; } const b = e.getBoundingClientRect(); o[s] = [Math.round(b.left * 10) / 10, Math.round(b.top * 10) / 10, Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]; } o.cols = getComputedStyle(document.querySelector('#ccWrap')).gridTemplateRows; o.mv = getComputedStyle(document.querySelector('.mvcol')).gridRow; return o; });
  console.log(JSON.stringify(r, null, 1));
  await br.close(); process.exit(0);
})();
