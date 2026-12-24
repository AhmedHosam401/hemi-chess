const { chromium } = require('playwright');
const http = require('http'), zlib = require('zlib');
const PUZ = {
  't/fork/1500/000': [{ i: 'aaaaa', f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', m: 'g8f6 h5f7', r: 1510, t: 'fork mateIn1 short' },
                    { i: 'bbbbb', f: '6k1/5ppp/8/8/8/2r5/5PPP/R3R1K1 b - - 0 1', m: 'c3c8 a1a8 c8a8 h2h3', r: 1544, t: 'fork long' }],
  't/mateIn1/300/000': [{ i: 'ccccc', f: '3r2k1/5ppp/8/8/8/8/1Q3PPP/4R1K1 b - - 0 1', m: 'd8d2 e1e8', r: 399, t: 'mateIn1 oneMove' }],
  'o/Sicilian_Defense/1500/000': [{ i: 'ddddd', f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', m: 'g8f6 h5f7', r: 1520, t: 'opening' }]
};
const CAT = { bands: [300, 1500], sections: [{ ar: 'من الافتتاحيات', themes: [] }, { ar: 'الأفكار الرئيسية', themes: ['fork'] }, { ar: 'كش مات', themes: ['mateIn1'] }],
  themes: [{ id: 'fork', ar: 'الشوكة', count: 798143, chunks: { '1500': 1 } }, { id: 'mateIn1', ar: 'كش مات في نقلة', count: 917785, chunks: { '300': 1 } }],
  openings: [{ id: 'Sicilian_Defense', ar: 'Sicilian Defense', count: 1200, chunks: { '1500': 1 } }] };
let hits = {}, up = true;
const srv = http.createServer((q, r) => {
  const path = q.url.replace('/pz/v1/', ''); hits[path] = (hits[path] || 0) + 1;
  const h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (!up) { r.writeHead(503, h); return r.end(); }
  if (path === 'catalog.json') { r.writeHead(200, h); return r.end(JSON.stringify(CAT)); }
  const key = path.replace('.json.gz', '');
  if (PUZ[key]) { r.writeHead(200, Object.assign({ 'Content-Encoding': 'gzip' }, h)); return r.end(zlib.gzipSync(JSON.stringify(PUZ[key]))); }
  r.writeHead(404, h); r.end();
}).listen(9141);
(async () => {
  let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_PZ = 'http://localhost:9141/pz/v1/'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', '"f"'); window.__HC_DB = 'http://localhost:9142'; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
  await p.click('[data-tab=pz]'); await p.waitForSelector('.pzsec');
  chk(await p.$$eval('.pzsec summary b', x => x.map(e => e.textContent).join('|')) === 'من الافتتاحيات|الأفكار الرئيسية|كش مات', 'sections');
  await p.click('.pzsec[data-i="1"] summary'); await p.click('.pzsec[data-i="0"] summary');
  chk((await p.textContent('.pzsec[data-i="1"] .pzthemes')).includes('798,143'), 'count shown');
  chk((await p.textContent('.pzsec[data-i="0"] .pzthemes')).includes('Sicilian Defense'), 'opening english');
  await p.screenshot({ path: '../shots13/pz-tab.png' });
  await p.click('[data-act=pzth][data-id=fork]'); await p.waitForSelector('.pzlist .pzc');
  chk(await p.$$eval('.pzlist .pzc', x => x.length) === 2, 'two puzzles listed');
  await p.screenshot({ path: '../shots13/pz-theme.png' });
  await p.click('.pzlist .pzc[data-n="1"]');
  await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  const st = () => p.evaluate(() => { const S = window.__hc.S(); return { mode: S.mode, v: S.v, c: S.humanColor, fl: !!S.flipped, step: S.pz.step, done: S.pz.done, n: S.game.moves.length }; });
  let s = await st(); chk(s.mode === 'puzzle' && s.v === 'f' && s.c === 1 && !s.fl && s.n === 1, 'board ' + JSON.stringify(s));
  await p.evaluate(() => window.__hc.varFns.playUci('h2h4', 'human')); await p.waitForTimeout(1000);
  s = await st(); chk(s.n === 1 && !s.done, 'wrong move taken back ' + JSON.stringify(s));
  await p.evaluate(() => window.__hc.varFns.playUci('a1a8', 'human')); await p.waitForTimeout(900);
  s = await st(); chk(s.n === 3 && s.step === 3 && !s.done, 'reply played ' + JSON.stringify(s));
  await p.screenshot({ path: '../shots13/pz-play.png' });
  await p.evaluate(() => window.__hc.varFns.playUci('h2h3', 'human')); await p.waitForSelector('.pzcard');
  chk((await p.textContent('.pzcard')).includes('1544'), 'rating on card');
  chk(await p.$$eval('.pzchips button', x => x.map(e => e.textContent).join()) === 'الشوكة', 'theme chip');
  await p.screenshot({ path: '../shots13/pz-card.png' });
  chk(await p.evaluate(() => JSON.parse(localStorage.getItem('hc_pzdb') || '{}').solved.bbbbb) === 1, 'saved as solved');
  await p.click('[data-pzdb=next]'); await p.waitForTimeout(1200);
  chk(await p.evaluate(() => window.__hc.S().pz.rec.i) === 'aaaaa', 'next puzzle of the list');
  await p.reload(); await p.waitForFunction(() => window.__hc && window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1, null, { timeout: 8000 }).catch(() => {});
  chk(await p.evaluate(() => { const S = window.__hc.S(); return !!(S && S.pz && S.pz.rec && S.pz.rec.i === 'aaaaa'); }), 'reload keeps puzzle');
  await p.evaluate(() => window.__hc.varFns.playUci('h5f7', 'human')); await p.waitForSelector('.pzcard');
  chk((await p.$$('.pzchips button')).length >= 1, 'chips after reload');
  chk(hits['catalog.json'] === 1 && hits['t/fork/1500/000.json.gz'] === 1, 'fetched once ' + JSON.stringify(hits));
  await p.evaluate(() => localStorage.removeItem('hc_view')); await p.reload(); await p.waitForSelector('#bnav [data-tab=pz]', { state: 'visible' });
  up = false; await p.click('[data-tab=pz]'); await p.waitForSelector('.pzsec');
  chk(true, 'cached catalogue works offline');
  await p.click('[data-act=pzmix]'); await p.waitForTimeout(1500);
  const after = await p.evaluate(() => { const S = window.__hc.S(); return !!(S && S.pz && S.pz.db); });
  chk(after || (await p.textContent('body')).includes('معرفناش'), 'mix offline: plays cached or says so');
  // never reachable: the tab says so and offers another try
  const c2 = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c2.addInitScript(() => { window.__HC_PZ = 'http://localhost:9141/pz/v1/'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', '"f"'); });
  const q = await c2.newPage(); q.on('pageerror', e => errs.push(e.message));
  await q.goto('http://localhost:8765/index.html'); await q.click('[data-tab=pz]'); await q.waitForSelector('.pzoff');
  chk((await q.$('[data-act=pzhalf], [data-act=puzzles]')) === null, 'no built-in list');
  await q.screenshot({ path: '../shots13/pz-off.png' });
  up = true; await q.click('[data-act=pzretry]'); await q.waitForSelector('.pzsec'); chk(true, 'retry works');
  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
