/* screenshot helper: the Alliance lobby (picture shared-A) and its "new room" dialog (shared-B); env THEME, BOARD (f = 8x8 / x = 14x14) */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9175), THEME = process.env.THEME || 'light', BOARD = process.env.BOARD || 'f';
(async () => {
  const now = Date.now();
  const db = await mock.create(MP, { halfchess: { users: { alice: { name: 'Alice', created: now } }, quad: {}, mq: {} } });
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); }, [MP, THEME]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', e));
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
  await pg.click('.bcard[data-board=' + BOARD + '] .bgame[data-g=alli]'); await pg.waitForSelector('[data-mm=find]'); await pg.waitForTimeout(800);
  await pg.screenshot({ path: '/home/claude/work/shots12/lobby-' + THEME + '.png' });
  if (process.env.OPEN) { await pg.click('.brow'); await pg.waitForTimeout(400); if (process.env.BIG) { await pg.click('.bsz button:nth-child(2)'); await pg.waitForTimeout(500); } await pg.screenshot({ path: '/home/claude/work/shots12/lobby-open-' + THEME + '.png' }); }
  if (process.env.NEW) { await pg.click('.mcard.pri[data-q=create]').catch(() => { }); await pg.waitForTimeout(800); await pg.screenshot({ path: '/home/claude/work/shots12/lobby-new-' + THEME + '.png' }); }
  await br.close(); process.exit(0);
})();
