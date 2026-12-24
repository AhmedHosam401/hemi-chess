const { chromium } = require('playwright');
const http = require('http'), zlib = require('zlib');
const BASE = process.env.BASE || 'http://localhost:8765';
const M = { f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', m: 'g8f6 h5f7' };
const L = { f: '6k1/5ppp/8/8/8/2r5/5PPP/R3R1K1 b - - 0 1', m: 'c3c8 a1a8 c8a8 e1a1' };
const rec = (i, b, r) => ({ i, f: b.f, m: b.m, r, t: 'fork' });
const PUZ = { 't/fork/1500/000': [rec('aaaaa', M, 1510), rec('bbbbb', L, 1544)], 't/fork/1500/001': [rec('ccccc', M, 1550)], 't/mateIn1/300/000': [rec('ddddd', M, 350), rec('aaaaa', M, 1510)] };
const CAT = { bands: [300, 1500], sections: [{ ar: 'الأفكار الرئيسية', themes: ['fork', 'mateIn1'] }],
  themes: [{ id: 'fork', ar: 'الشوكة', count: 798143, chunks: { '1500': 2 } }, { id: 'mateIn1', ar: 'مات في 1', count: 500000, chunks: { '300': 1 } }], openings: [] };
let down = false, broken = null, hits = 0;
const srv = http.createServer((q, r) => {
  const path = q.url.replace('/pz/v1/', ''), h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (down) { r.writeHead(503, h); return r.end(); }
  if (path === 'catalog.json') { r.writeHead(200, h); return r.end(JSON.stringify(CAT)); }
  const key = path.replace('.json.gz', ''); hits++;
  if (key === broken) { r.writeHead(500, h); return r.end(); }
  if (PUZ[key]) { r.writeHead(200, Object.assign({ 'Content-Encoding': 'gzip' }, h)); return r.end(zlib.gzipSync(JSON.stringify(PUZ[key]))); }
  r.writeHead(404, h); r.end();
}).listen(9144);
(async () => {
  let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_PZ = 'http://localhost:9144/pz/v1/'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', '"f"'); window.__HC_DB = 'http://localhost:9142'; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const meta = () => p.evaluate(() => JSON.parse(localStorage.getItem('hc_pack') || 'null'));
  const ready = () => p.waitForFunction(() => { const S = window.__hc && window.__hc.S(); return S && S.pz && S.pz.pack && S.pz.step >= 1 && !S.pz.busy; });
  const solve = async () => {
    for (let i = 0; i < 4; i++) {
      const z = await p.evaluate(() => { const z = window.__hc.S().pz; return { done: z.done, mv: z.p.s[z.step] }; });
      if (z.done) return;
      await p.evaluate(u => window.__hc.varFns.playUci(u, 'human'), z.mv); await p.waitForTimeout(950);
    }
  };
  const box = () => p.textContent('#pkBox');
  await p.goto(BASE + '/index.html'); await p.waitForSelector('#bnav .bt');
  await p.click('[data-tab=pz]'); await p.waitForSelector('[data-act=go-pack]');
  chk((await p.textContent('[data-act=go-pack]')).includes('من غير نت'), 'row before any pack');
  await p.click('[data-act=go-pack]'); await p.waitForSelector('[data-act=pk-new]');
  chk(await p.$$eval('[data-act=pk-new]', x => x.length) === 3, 'three sizes');
  await p.screenshot({ path: '../shots14/pack-sizes.png' });

  /* a download that loses one file stops, and continues later */
  broken = 't/fork/1500/001';
  await p.click('[data-act=pk-new][data-n="1000"]'); await p.waitForSelector('[data-act=pk-resume]', { timeout: 15000 });
  let m = await meta(); chk(m.state === 'paused' && m.got === 3, 'stopped with what arrived ' + JSON.stringify({ s: m.state, g: m.got }));
  await p.screenshot({ path: '../shots14/pack-stopped.png' });
  broken = null; const before = hits;
  await p.click('[data-act=pk-resume]'); await p.waitForSelector('[data-act=pk-start]', { timeout: 15000 });
  m = await meta(); chk(m.state === 'ready' && m.got === 4 && hits - before === 1, 'only the missing file, no duplicates ' + JSON.stringify({ s: m.state, g: m.got, h: hits - before }));
  chk((await box()).includes('جاهز للاستخدام دون اتصال'), 'ready text');
  await p.screenshot({ path: '../shots14/pack-ready.png' });

  /* solving with the library server gone */
  down = true;
  await p.click('[data-act=pk-start]'); await ready();
  chk((await p.textContent('.pzrl')).includes('من الحزمة'), 'pack line');
  const id1 = await p.evaluate(() => window.__hc.S().pz.rec.i);
  await p.reload(); await ready();
  chk(await p.evaluate(() => window.__hc.S().pz.rec.i) === id1, 'same puzzle after reload');
  await solve(); await p.waitForSelector('[data-pzdb=next]');
  chk((await meta()).pos === 1, 'used up');
  chk((await p.evaluate(() => JSON.parse(localStorage.getItem('hc_pzr')).n)) === 1, 'rated');
  await p.click('[data-pzdb=next]'); await p.waitForTimeout(600); await ready();
  chk(await p.evaluate(() => window.__hc.S().pz.rec.i) !== id1, 'next puzzle');
  await p.click('#rail [data-act=pznext]'); await p.waitForTimeout(600); await ready();
  chk((await meta()).pos === 2, 'skipped one');
  await solve(); await p.click('[data-pzdb=next]'); await p.waitForTimeout(600); await ready();
  await solve(); await p.click('[data-pzdb=next]'); await p.waitForSelector('#dlg[open]');
  chk((await p.textContent('#dlg')).includes('خلصت الحزمة'), 'finished dialog');
  await p.click('#dlg[open] .btn.pri'); await p.waitForSelector('#pkBox');
  chk((await box()).includes('خلصت الحزمة') && await p.$$eval('[data-act=pk-new]', x => x.length) === 3, 'a new pack is offered');

  /* delete */
  await p.click('[data-act=pk-del]'); await p.click('#dlg[open] .btn.danger'); await p.waitForTimeout(500);
  chk(await meta() === null && !(await p.$('[data-act=pk-del]')), 'deleted');
  await p.click('#home .subback'); await p.waitForSelector('[data-act=trn-streak]');
  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.split('\n').slice(0, 6).join(' ')); process.exit(1); });
