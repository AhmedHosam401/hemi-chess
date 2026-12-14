const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
(async () => {
  const now = Date.now();
  const db = await mock.create(9156, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r) => ({ id: 'u:' + id, name, k: id, r });
  db.put('halfchess/quad/ALF', { v: 1, bd: 't', created: now - 99999, tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e4 e7e5', p: { 0: pm('a', 'Abdelrahman Mohamed Ali', 1380), 1: pm('b', 'Sara', 1390), 2: pm('c', 'Mohamed Eldesouky Hassan', 1425), 3: pm('d', 'Youssef', 1350) } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9156'; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'c', name: 'c' })); } catch (e) {} });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8765/index.html#q=ALF'); await pg.waitForTimeout(2500);
  const r = await pg.evaluate(() => ({
    docW: document.documentElement.scrollWidth,
    cards: [...document.querySelectorAll('.acard')].map(c => ({ seat: c.dataset.seat, w: Math.round(c.getBoundingClientRect().width), x: Math.round(c.getBoundingClientRect().left), clip: [...c.querySelectorAll('.anm span')].some(e => e.scrollWidth > e.clientWidth + 1), fs: getComputedStyle(c.querySelector('.anm span')).fontSize })),
    bottom: [...document.querySelectorAll('#qBotP .acard')].map(c => c.dataset.seat), top: [...document.querySelectorAll('#qTopP .acard')].map(c => c.dataset.seat)
  }));
  console.log(JSON.stringify(r), errs.join('|'));
  await pg.screenshot({ path: '/home/claude/work/shots12/alf.png' });
  await br.close(); process.exit(0);
})();
