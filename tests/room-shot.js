const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9170), THEME = process.env.THEME || 'light', OUT = process.env.OUT || 'duo-room';
(async () => {
  const now = Date.now();
  const p = { 0: { id: 'u:alice', name: 'Alice', k: 'alice', r: 1200, t: 1 }, 1: { id: 'u:omar', name: 'Omar', k: 'omar', r: 1180, t: 1 }, 2: { id: 'u:sara', name: 'Sara', k: 'sara', r: 1310, t: 2 } };
  const db = await mock.create(MP, { halfchess: { duo: { 51237: { v: 1, bd: 'f', created: now, n: 4, k: 1, tm: 'r', tc: { base: 300, inc: 5 }, mv: '', p } }, users: { alice: { name: 'Alice', created: now } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); }, [MP, THEME]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
  await pg.goto('http://localhost:8765/index.html#d=' + (process.env.CODE || '51237')); await pg.waitForTimeout(3000);
  await pg.screenshot({ path: '/home/claude/work/shots12/' + OUT + '-' + THEME + '.png' });
  const info = await pg.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, t: (document.querySelector('#duoRoom') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 600) }));
  console.log(JSON.stringify(info)); if (process.env.DBG) console.log(JSON.stringify(await pg.evaluate(() => { const h = document.querySelector('.rmseat .ht'); const cs = getComputedStyle(h); const b = h.querySelector('b'), sp = h.querySelector('span'); const r = e => { const x = e.getBoundingClientRect(); return [Math.round(x.top), Math.round(x.height)]; }; return { jc: cs.justifyContent, d: cs.display, fd: cs.flexDirection, h: r(h), b: r(b), sp: r(sp), bm: getComputedStyle(b).margin, spm: getComputedStyle(sp).margin, spmh: getComputedStyle(sp).minHeight, sd: getComputedStyle(h.parentNode).alignItems, card: r(h.parentNode) }; })));
  await br.close(); process.exit(0);
})();
