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
  chk(await p.$$eval('#hsize b', x => x.map(e => e.textContent).join()) === '8×8', '8x8 chosen');
  await p.click('#hsize'); await p.waitForSelector('#hsize b:text-is("4×8")'); await p.waitForSelector('.pzsec');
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
  chk(await p.evaluate(() => JSON.parse(localStorage.getItem('hc_pzstreak_h')).v === 'h' && !localStorage.getItem('hc_pzstreak')), 'streak kept in the 4x8 record');
  chk(await solve(), 'streak puzzle solved');
  // offline pack
  await home(); await p.click('[data-act=go-pack]'); await p.waitForSelector('[data-act=pk-new]'); await p.click('[data-act=pk-new]');
  await p.waitForSelector('[data-act=pk-start]', { timeout: 30000 });
  chk((await p.textContent('#pkBox')).includes('4×8'), 'pack marked 4x8');
  await p.click('[data-act=pk-start]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.pack && window.__hc.S().pz.step === 1);
  chk(await solve(), 'pack puzzle solved');
  // ---------- every training section follows the board ----------
  const row = a => p.textContent('[data-act=' + a + ']');
  const ls = k => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
  const tag = () => p.$$eval('#home .pagehead h2', x => x.map(e => e.textContent).join(' / '));
  const board = async v => { await home(); const want = v === 'h' ? '4×8' : '8×8'; if ((await p.textContent('#hsize b')) !== want) await p.click('#hsize'); await p.waitForSelector('#hsize b:text-is("' + want + '")'); };
  await board('h');
  chk((await tag()).includes('التدريب 4×8'), 'training heading says 4x8');
  chk((await row('trn-streak')).includes('1'), '4x8 streak row shows its run');
  const left4 = (await ls('hc_pack_h'));
  chk(left4 && left4.bd === 'h' && !(await ls('hc_pack')), 'pack kept in the 4x8 record');
  await p.screenshot({ path: '/home/claude/work/shots14/train-4.png', fullPage: true });
  await board('f');
  chk((await tag()).includes('التدريب 8×8'), 'training heading says 8x8');
  chk((await row('trn-streak')).includes('أفضل سلسلة: 0'), '8x8 streak is its own');
  chk((await row('go-pack')).includes('من غير نت'), '8x8 has no pack yet');
  await p.click('[data-act=go-pack]'); await p.waitForSelector('[data-act=pk-new]');
  chk((await tag()).includes('8×8'), 'pack page says 8x8');
  await p.click('[data-act=pk-new][data-n="1000"]'); await p.waitForSelector('[data-act=pk-start]', { timeout: 40000 });
  chk((await ls('hc_pack')).bd === 'f', '8x8 pack saved on its own');
  await board('h'); await p.click('[data-act=go-pack]'); await p.waitForSelector('[data-act=pk-start]');
  chk((await p.textContent('#pkBox')).includes('4×8'), '4x8 pack still there');
  await p.click('[data-act=pk-start]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.pack && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => window.__hc.S().pz.rec.f.split('/')[0].length <= 4) && await solve(), '4x8 pack puzzle after the 8x8 download');
  // coordinates
  await board('h'); await p.click('[data-act=go-coord]'); await p.waitForSelector('[data-act=co-start]');
  chk((await tag()).includes('4×8'), 'coordinates page says 4x8');
  await p.click('[data-act=co-mode][data-k=find]'); await p.click('[data-act=co-start]'); await p.waitForSelector('#coBoard .sq');
  chk(await p.$$eval('#coBoard .sq', x => x.length) === 32, '32 squares');
  await p.screenshot({ path: '/home/claude/work/shots14/coord-4.png' });
  const names = [];
  for (let k = 0; k < 6; k++) {
    const n = (await p.textContent('#coAsk .cosq')).trim(); names.push(n);
    const i = 'efgh'.indexOf(n[0]) + (+n.slice(1) - 1) * 4;
    const b = await p.locator('#coBoard .sq').nth(i).boundingBox();
    await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(260);
  }
  chk(names.every(n => /^[e-h][1-8]$/.test(n)) && (await p.textContent('#coScore')) === '6', '4x8 find mode ' + names.join(' '));
  await p.click('[data-act=co-quit]'); await p.click('[data-act=co-mode][data-k=name]'); await p.click('[data-act=co-start]'); await p.waitForSelector('#coChoices button');
  const opts = await p.$$eval('#coChoices button', x => x.map(e => e.textContent));
  chk(opts.length === 4 && opts.every(n => /^[e-h][1-8]$/.test(n)), '4x8 name mode ' + opts.join(' '));
  await p.screenshot({ path: '/home/claude/work/shots14/coord-4-name.png' });
  // a finished session is scored for this board only
  await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 60000; setTimeout(() => { Date.now = real; }, 700); });
  await p.waitForSelector('.coend', { timeout: 5000 });
  const co = await ls('hc_coord');
  chk(co.h && co.h.log.length === 1 && !(co.log || []).length, '4x8 session kept apart');
  // mistakes
  await board('h'); await p.click('[data-act=pzmix]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  await p.evaluate(() => { const z = window.__hc.S().pz; const G = window.__hc.S().game; const good = z.p.s[z.step];
    const bad = G.pos.legalMoves().map(m => G.core.uci(m)).filter(u => u !== good)[0]; window.__hc.varFns.playUci(bad, 'human'); });
  await p.waitForTimeout(1500);
  const mis = await ls('hc_pzmist');
  chk(mis && mis.length === 1 && mis[0].f.split('/')[0].length <= 4, 'mistake queued on 4x8 ' + JSON.stringify(mis && mis.length));
  await board('f'); chk(/: 0/.test(await row('trn-mist')), '8x8 has no mistakes');
  await p.click('[data-act=trn-mist]'); await p.waitForTimeout(400);
  chk(await p.evaluate(() => !window.__hc.S() || !window.__hc.S().pz || !window.__hc.S().pz.mist || window.__hc.S().pz.rec.f.split('/').length !== 8 || window.__hc.S().pz.done), 'nothing to practise on 8x8');
  await board('h'); chk(/: 1/.test(await row('trn-mist')), '4x8 shows one mistake');
  await p.click('[data-act=trn-mist]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.mist && window.__hc.S().pz.step === 1);
  chk(await solve(), '4x8 mistake solved');
  chk((await ls('hc_pzmist')).length === 0, 'removed after a clean solve');
  // evaluation
  await board('h'); await p.click('[data-act=trn-eval]');
  const fens = [];
  for (let k = 0; k < 4; k++) {
    await p.waitForFunction(() => { const s = window.__hc.S(); return s && s.pz && s.pz.ev && !s.pz.ev.res && document.querySelector('#evRange'); }, null, { timeout: 15000 });
    const f = await p.evaluate(() => window.__hc.S().pz.ev.fen); fens.push(f);
    if (!k) await p.screenshot({ path: '/home/claude/work/shots14/eval-4.png' });
    await p.click('[data-pzdb=evsend]');
    await p.waitForFunction(() => window.__hc.S().pz.ev.res, null, { timeout: 30000 });
    if (!k) await p.screenshot({ path: '/home/claude/work/shots14/eval-4-result.png' });
    if (k < 3) await p.click('[data-pzdb=evnext]');
  }
  chk(fens.every(f => f.split(' ')[0].split('/').length === 8 && f.split('/')[0].length <= 4), 'evaluation positions are 4x8 ' + fens[0]);
  chk((await ls('hc_evr_h')).n === 4 && (await ls('hc_evstat_h')).n === 4 && !(await ls('hc_evr')), '4x8 evaluation rating kept apart');
  // and the full board still works
  await board('f'); await p.click('[data-act=trn-eval]');
  await p.waitForFunction(() => { const s = window.__hc.S(); return s && s.pz && s.pz.ev && document.querySelector('#evRange'); }, null, { timeout: 15000 });
  await p.click('[data-pzdb=evsend]'); await p.waitForFunction(() => window.__hc.S().pz.ev.res, null, { timeout: 30000 });
  chk((await ls('hc_evr')).n === 1, '8x8 evaluation saved');
  await home();
  // back to the full board
  await home(); if ((await p.textContent('#hsize b')) !== '8×8') await p.click('#hsize'); await p.waitForSelector('#hsize b:text-is("8×8")'); await p.waitForSelector('.pzsec');
  chk((await p.textContent('.hcard.daily')).includes('8×8'), 'daily card says 8x8 again');
  await p.click('[data-act=pzmix]'); await p.waitForFunction(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.step === 1);
  chk(await p.evaluate(() => window.__hc.S().pz.p.f.split('/').length === 8 && window.__hc.S().pz.p.f.split('/')[0].length > 1), 'an 8x8 puzzle');
  chk(!errs.length, 'no page errors ' + errs.join(';'));
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.split('\n')[0]); process.exit(1); });
