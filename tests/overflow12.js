const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const hash = process.argv[2] || '#d=D4H', theme = process.env.THEME || 'light';
  const now = Date.now();
  const db = await mock.create(9151, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, extra) => Object.assign({ id: 'u:' + id, name, k: id, r }, extra || {});
  const four = () => ({ 0: pm('sara', 'Sara', 1310, { t: 1 }), 1: pm('laila', 'Laila', 1240, { t: 1 }), 2: pm('ahmed', 'Ahmed', 1380, { t: 2 }), 3: pm('omar', 'Omar', 1180, { t: 2 }) });
  db.put('halfchess/duo/D8F', { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', p: four() });
  db.put('halfchess/duo/D4H', { v: 1, bd: 'h', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e3 e7e6 f2f3 f7f6', p: four() });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([t, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: t, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } catch (e) {} }, [theme, 9151]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
  await pg.goto('http://localhost:8765/index.html' + hash); await pg.waitForTimeout(2200);
  const r = await pg.evaluate(() => {
    const out = [], W = document.documentElement.clientWidth;
    out.push('docW ' + document.documentElement.scrollWidth + ' clientW ' + W);
    document.querySelectorAll('#duoGame *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > 360.5 || b.left < -0.5)) out.push((e.id ? '#' + e.id : '') + '.' + (e.className && e.className.baseVal === undefined ? e.className : '') + ' ' + e.tagName + ' ' + Math.round(b.left) + '-' + Math.round(b.right)); });
    document.querySelectorAll('#duoGame .pname span').forEach(e => { if (e.scrollWidth > e.clientWidth + .5) out.push('CLIP name ' + e.textContent + ' ' + e.scrollWidth + '/' + e.clientWidth); });
    return out.slice(0, 30);
  });
  console.log(r.join('\n'));
  await br.close(); db.close && db.close(); process.exit(0);
})();
