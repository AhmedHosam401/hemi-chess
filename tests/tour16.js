/* dialog tour: the screens that have a reference picture, light theme */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const mock = require('./mock-rtdb.js');
const ROOT = path.join(process.argv[2], 'pz/v1');
http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.replace('/pz/v1/', ''))); const h = { 'Access-Control-Allow-Origin': '*' }; if (!fs.existsSync(f)) { r.writeHead(404, h); return r.end(); } if (f.endsWith('.gz')) h['Content-Encoding'] = 'gzip'; r.writeHead(200, h); r.end(fs.readFileSync(f)); }).listen(9150);
(async () => {
  const now = Date.now();
  await mock.create(9197, { halfchess: { users: { tester: { name: 'Tester', created: now } }, rankf: { blitz: { a: { r: 1842, n: 'Youssef', g: 30 }, b: { r: 1710, n: 'Mostafa', g: 12 }, c: { r: 1655, n: 'Yaseen', g: 9 }, tester: { r: 1490, n: 'Tester', g: 7 }, d: { r: 1338, n: 'Kareem', g: 4 }, e: { r: 1291, n: 'Zaki', g: 3 } } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9197'; window.__HC_PZ = 'http://localhost:9150/pz/v1/'; if (!sessionStorage.init) { sessionStorage.init = 1; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); localStorage.setItem('hc_hb', '"f"'); } });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(5000); pg.on('pageerror', e => console.log('ERR', String(e)));
  const home = async () => { await pg.evaluate(() => localStorage.removeItem('hc_view')).catch(() => {}); await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.waitForTimeout(400); };
  const shot = async n => { await pg.waitForTimeout(600); await pg.screenshot({ path: '/home/claude/work/shots15/d-' + n + '.png' }); };
  const only = process.argv[3]; const step = async (n, f) => { if (only && n !== only) return; try { await home(); await f(); await shot(n); } catch (e) { console.log(n, 'FAIL', String(e).split('\n')[0]); } };
  await step('board', async () => { await pg.locator('#hsize').dispatchEvent('contextmenu'); });
  await step('boardopen', async () => { await pg.locator('#hsize').dispatchEvent('contextmenu'); await pg.click('#dlg >> text=شرح طريقة اللعب >> nth=1'); });
  await step('start', async () => { await pg.click('text=العب >> visible=true'); });
  await step('cpulevel', async () => { await pg.click('text=العب >> visible=true'); await pg.click('#dlg >> text=مستوى'); });
  await step('newroom', async () => { await pg.click('text=العب >> visible=true'); await pg.click('#dlg >> text=أونلاين'); await pg.locator('#dlg button.pri', { hasText: 'ابدأ' }).last().click(); });
  await step('rank', async () => { await pg.click('#bnav [data-tab=more]'); await pg.click('#home [data-act=go-me]'); await pg.click('#home [data-act=rank]'); });
  await step('themes', async () => { await pg.click('#bnav [data-tab=pz]'); await pg.waitForSelector('.pzsec'); await pg.click('.pzsec[data-i="1"] summary'); });
  await step('modes', async () => { await pg.click('#bnav [data-tab=modes]'); });
  await br.close(); process.exit(0);
})();
