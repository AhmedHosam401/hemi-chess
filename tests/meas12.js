const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const hash = process.argv[2] || '#d=D8F', sels = process.argv.slice(3), theme = process.env.THEME || 'light';
  const now = Date.now();
  const db = await mock.create(9152, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, extra) => Object.assign({ id: 'u:' + id, name, k: id, r }, extra || {});
  const four = () => ({ 0: pm('sara', 'Sara', 1310, { t: 1 }), 1: pm('laila', 'Laila', 1240, { t: 1 }), 2: pm('ahmed', 'Ahmed', 1380, { t: 2 }), 3: pm('omar', 'Omar', 1180, { t: 2 }) });
  db.put('halfchess/duo/D8F', { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', p: four() });
  db.put('halfchess/duo/D4H', { v: 1, bd: 'h', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e3 e7e6 f2f3 f7f6', p: four() });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([t, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: t, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } catch (e) {} }, [theme, 9152]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
  await pg.goto('http://localhost:8765/index.html' + hash); await pg.waitForTimeout(2200);
  const r = await pg.evaluate((sels) => sels.map(s => { const e = document.querySelector(s); if (!e) return s + ' -'; const b = e.getBoundingClientRect(), c = getComputedStyle(e); return s + ' x' + b.left.toFixed(1) + '-' + b.right.toFixed(1) + ' y' + b.top.toFixed(1) + '-' + b.bottom.toFixed(1) + ' w' + b.width.toFixed(1) + ' h' + b.height.toFixed(1) + ' fs' + c.fontSize; }), sels);
  console.log(r.join('\n'));
  await br.close(); db.close && db.close(); process.exit(0);
})();
