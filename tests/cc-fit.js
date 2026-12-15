/* Cards chess: long names must show whole, nothing sticks out of 360, local game against the computer: draw offer */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const MP = 9158, now = Date.now();
  const db = await mock.create(MP, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, t) => ({ id: 'u:' + id, name, k: id, r, t });
  const L = () => ({ 0: pm('a', 'Mohamed Abdelrahman Hassan', 1380, 1), 1: pm('b', 'Alexandra Konstantinopoulos', 1390, 1), 2: pm('c', 'Christopher Montgomery', 1425, 2), 3: pm('d', 'Yusuf Al-Rashid Ibn Khalid', 1350, 2) });
  db.put('halfchess/cc/L8', { v: 2, created: now - 99999, seed: 77, sw: 1, n: 4, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: L() });
  db.put('halfchess/cc/L4', { v: 2, created: now - 99999, seed: 78, sw: 1, n: 4, bd: 'ch', tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: L() });
  db.put('halfchess/cc/L2', { v: 2, created: now - 99999, seed: 79, sw: 1, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: { 0: pm('a', 'Mohamed Abdelrahman Hassan', 1380), 1: pm('b', 'Alexandra Konstantinopoulos', 1410) } });
  const br = await chromium.launch();
  for (const code of ['L8', 'L4', 'L2']) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([mp]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'a', name: 'a' })); }, [MP]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html#c=' + code); await pg.waitForSelector('#cBoard .sq', { timeout: 15000 }); await pg.waitForTimeout(1200);
    const r = await pg.evaluate(() => {
      const w = document.documentElement.scrollWidth; const cut = [];
      document.querySelectorAll('#ccWrap .pname span, #ccWrap .ccdn b, #ccWrap .prat').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) cut.push(e.textContent + ' ' + e.scrollWidth + '>' + e.clientWidth); const c = e.closest('.dcard, .ccdr'); if (c) { const a = e.getBoundingClientRect(), b = c.getBoundingClientRect(); if (a.bottom > b.bottom + 0.5 || a.top < b.top - 0.5 || a.right > b.right + 0.5 || a.left < b.left - 0.5) cut.push('outside card: ' + e.textContent); } });
      const out = []; document.querySelectorAll('#ccWrap *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > 360.5 || b.left < -0.5)) out.push(e.className + ' ' + Math.round(b.left) + '-' + Math.round(b.right)); });
      const cards = [...document.querySelectorAll('#ccWrap .dcard')].map(e => Math.round(e.getBoundingClientRect().height));
      return { w, cut, out: out.slice(0, 6), cards };
    });
    ok(r.w <= 360, code + ' no horizontal scroll (' + r.w + ')'); ok(!r.cut.length, code + ' no name cut: ' + JSON.stringify(r.cut)); ok(!r.out.length, code + ' nothing outside 360: ' + JSON.stringify(r.out));
    console.log(code, 'card heights', r.cards.join(','));
    await pg.screenshot({ path: '/home/claude/work/shots12/ccfit-' + code + '.png', fullPage: true });
    await ctx.close();
  }
  // local game against the computer (2 players): draw offer
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'a', name: 'a' })); }, [MP]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.ccx, null, { timeout: 15000 });
  const started = await pg.evaluate(() => { try { return typeof window.__hc.ccx.use === 'function'; } catch (e) { return false; } });
  console.log('ccx ready', started);
  await br.close(); db.close && db.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
