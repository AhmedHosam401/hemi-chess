const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const now = Date.now();
  const db = await mock.create(9153, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, extra) => Object.assign({ id: 'u:' + id, name, k: id, r }, extra || {});
  db.put('halfchess/duo/HB8', { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'r', hb: true, hbt: { 10: 'n' }, tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', p: { 0: pm('ahmed', 'Ahmed', 1380, { t: 1 }), 1: pm('laila', 'Laila', 1240, { t: 1 }), 2: pm('sara', 'Sara', 1310, { t: 2 }), 3: pm('omar', 'Omar', 1180, { t: 2 }) } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([t, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: t, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } catch (e) {} }, ['light', 9153]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
  await pg.goto('http://localhost:8765/index.html#d=HB8'); await pg.waitForTimeout(2500);
  const r = await pg.evaluate(() => { const els = [...document.querySelectorAll('#dBoard .pci.hbp')]; return els.map(e => e.getAttribute('data-pc') + ' ' + getComputedStyle(e).animationName + ' ' + getComputedStyle(e).transform).join(' | '); });
  console.log('pulsing:', r);
  const bar = await pg.evaluate(() => [...document.querySelectorAll('#hbBar .hbt')].map(b => b.textContent.trim() + (b.classList.contains('pick') ? '*' : '') + (b.disabled ? 'x' : '')).join(','));
  console.log('bar:', bar);
  await br.close(); db.close && db.close(); process.exit(0);
})();
