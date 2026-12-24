// the puzzles tab on both boards, against libraries produced by tools/pzdb/build.py (folder given as argument)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const srv = http.createServer((q, r) => {
  const f = path.join(process.argv[2], decodeURIComponent(q.url.split('?')[0]));
  const h = { 'Access-Control-Allow-Origin': '*' };
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, h); return r.end(); }
  r.writeHead(200, h); r.end(fs.readFileSync(f));
}).listen(9160);
(async () => {
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_PZ = 'http://localhost:9160/pz/v1/'; window.__HC_DB = 'http://localhost:9161'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', '"f"'); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
  const pz = () => p.evaluate(() => window.__hc.S() && window.__hc.S().pz);
  const home = async () => { await p.evaluate(() => localStorage.removeItem('hc_view')); await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt'); await p.click('[data-tab=pz]'); };
  const solve = async () => {
    for (let k = 0; k < 8; k++) {
      await p.waitForFunction(() => { const z = window.__hc.S().pz; return z.done || (z.step > 0 && !z.busy); }, null, { timeout: 8000 });
      if ((await pz()).done) return true;
      await p.evaluate(() => { const z = window.__hc.S().pz; window.__hc.varFns.playUci(z.p.s[z.step], 'human'); });
      await p.waitForTimeout(150);
    }
    return (await pz()).done;
  };
  await p.click('[data-tab=pz]'); await p.waitForSelector('.pzsec');
  chk(await p.$$eval('.pzbseg button.on', x => x.map(e => e.textContent).join()) === '8×8', '8x8 chosen');
  await p.click('.pzbseg [data-k=h]'); await p.waitForSelector('.pzbseg button.on[data-k=h]'); await p.waitForSelector('.pzsec');
  console.log(await p.$$eval('.pzsec summary b', x => x.map(e => e.textContent).join(' | ')));
  await p.screenshot({ path: '/home/claude/work/shots14/half-tab.png' });
  await p.click('.pzsec[data-i="0"] summary');
  chk((await p.textContent('.pzsec[data-i="0"] .pzthemes')).includes('1. '), 'half-board opening groups listed');
  await p.click('.pzsec[data-i="1"] summary');
  await p.click('.pzsec[data-i="1"] [data-id=middlegame]'); await p.waitForSelector('.pzlist .pzc');
  await p.click('.pzlist .pzc[data-n="0"]');
  await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => window.__hc.S().pz.p.f.split('/')[0].length <= 4), 'a half-board puzzle is loaded');
  await p.screenshot({ path: '/home/claude/work/shots14/half-puzzle.png' });
  chk(await solve(), 'half-board puzzle solved with its own line');
  chk(await p.evaluate(() => !!localStorage.getItem('hc_pzr_h') && !localStorage.getItem('hc_pzr')), 'the half board keeps its own rating');
  await p.screenshot({ path: '/home/claude/work/shots14/half-solved.png' });
  await p.click('[data-pzdb=next]'); await p.waitForFunction(() => window.__hc.S().pz && !window.__hc.S().pz.done && window.__hc.S().pz.step === 1);
  chk(true, 'next puzzle');
  // several puzzles of the sample, to catch a line the app cannot play
  let okAll = 0;
  for (let n = 0; n < 6; n++) {
    await p.evaluate(() => { const z = window.__hc.S().pz; z.done = true; });
    await home(); await p.waitForSelector('[data-act=pzmix]'); await p.click('[data-act=pzmix]');
    await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
    if (await solve()) okAll++;
  }
  chk(okAll === 6, 'six mixed puzzles solved ' + okAll);
  // daily
  await home(); await p.waitForSelector('[data-act=daily]');
  chk((await p.textContent('.hcard.daily')).includes('4×8'), 'daily card says 4x8');
  await p.click('[data-act=daily]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.daily);
  chk(await solve(), 'half-board daily solved');
  // streak
  await home(); await p.click('[data-act=trn-streak]'); await p.getByRole('button', { name: 'ابدأ السلسلة' }).click();
  await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.streak && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => JSON.parse(localStorage.getItem('hc_pzstreak')).v === 'h'), 'streak stays on 4x8');
  chk(await solve(), 'streak puzzle solved');
  // offline pack
  await home(); await p.click('[data-act=go-pack]'); await p.waitForSelector('[data-act=pk-new]'); await p.click('[data-act=pk-new]');
  await p.waitForSelector('[data-act=pk-start]', { timeout: 30000 });
  chk((await p.textContent('#pkBox')).includes('4×8'), 'pack marked 4x8');
  await p.click('[data-act=pk-start]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.pack && window.__hc.S().pz.step === 1);
  chk(await solve(), 'pack puzzle solved');
  // back to the full board
  await home(); await p.click('.pzbseg [data-k=f]'); await p.waitForSelector('.pzsec');
  chk((await p.textContent('.hcard.daily')).includes('8×8'), 'daily card says 8x8 again');
  await p.click('[data-act=pzmix]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => window.__hc.S().pz.p.f.split('/').length === 8 && window.__hc.S().pz.p.f.split('/')[0].length > 1), 'an 8x8 puzzle');
  chk(!errs.length, 'no page errors ' + errs.join(';'));
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.split('\n')[0]); process.exit(1); });
