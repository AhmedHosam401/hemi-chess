// the app reading a library produced by tools/pzdb/build.py (folder given as argument)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(process.argv[2], 'pz/v1');
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.replace('/pz/v1/', '')));
  const h = { 'Access-Control-Allow-Origin': '*' };
  if (!fs.existsSync(f)) { r.writeHead(404, h); return r.end(); }
  if (f.endsWith('.gz')) h['Content-Encoding'] = 'gzip';
  r.writeHead(200, h); r.end(fs.readFileSync(f));
}).listen(9150);
(async () => {
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_PZ = 'http://localhost:9150/pz/v1/'; window.__HC_DB = 'http://localhost:9151'; localStorage.setItem('hc_hb', JSON.stringify('f')); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
  await p.click('[data-tab=pz]'); await p.waitForSelector('.pzsec');
  console.log(await p.$$eval('.pzsec summary b', x => x.map(e => e.textContent).join(' | ')));
  await p.click('.pzsec[data-i="0"] summary');
  chk((await p.textContent('.pzsec[data-i="0"] .pzthemes')).includes('Sicilian Defense'), 'openings listed');
  await p.click('.pzsec[data-i="1"] summary');
  await p.click('.pzsec[data-i="1"] [data-act=pzth]'); await p.waitForSelector('.pzlist .pzc');
  chk(await p.$$eval('.pzlist .pzc', x => x.length) > 0, 'theme list loads');
  await p.click('.pzlist .pzc[data-n="0"]');
  await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => window.__hc.S().game.moves.length === 1), 'puzzle on the board');
  chk(!errs.length, 'no page errors ' + errs.join(';'));
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
