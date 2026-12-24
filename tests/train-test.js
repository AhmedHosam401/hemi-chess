const { chromium } = require('playwright');
const http = require('http'), zlib = require('zlib');
const BASE = process.env.BASE || 'http://localhost:8765';
const P = {
  aaaaa: { i: 'aaaaa', f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', m: 'g8f6 h5f7', r: 1510, t: 'fork mateIn1 short' },
  bbbbb: { i: 'bbbbb', f: '6k1/5ppp/8/8/8/2r5/5PPP/R3R1K1 b - - 0 1', m: 'c3c8 a1a8 c8a8 e1a1', r: 1544, t: 'fork long' }
};
const PUZ = { 't/fork/1500/000': [P.aaaaa, P.bbbbb] };
const CAT = { bands: [1500], sections: [{ ar: 'الأفكار الرئيسية', themes: ['fork'] }],
  themes: [{ id: 'fork', ar: 'الشوكة', count: 798143, chunks: { '1500': 1 } }], openings: [] };
const srv = http.createServer((q, r) => {
  const path = q.url.replace('/pz/v1/', ''), h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (path === 'catalog.json') { r.writeHead(200, h); return r.end(JSON.stringify(CAT)); }
  const key = path.replace('.json.gz', '');
  if (PUZ[key]) { r.writeHead(200, Object.assign({ 'Content-Encoding': 'gzip' }, h)); return r.end(zlib.gzipSync(JSON.stringify(PUZ[key]))); }
  r.writeHead(404, h); r.end();
}).listen(9143);
const sqOf = n => (+n[1] - 1) * 8 + 'abcdefgh'.indexOf(n[0]);
(async () => {
  let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_PZ = 'http://localhost:9143/pz/v1/'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', '"f"'); window.__HC_DB = 'http://localhost:9142'; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const S = () => p.evaluate(() => { const S = window.__hc.S(); if (!S) return null; const z = S.pz || {}; return { mode: S.mode, id: z.rec && z.rec.i, step: z.step, done: z.done, n: S.game.moves.length, fl: !!S.flipped, streak: z.streak, mist: z.mist, busy: z.busy }; });
  const ls = k => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
  const tap = async (root, name, flipped) => {
    const b = await p.locator(root).boundingBox(), sq = sqOf(name), f = sq % 8, r = (sq / 8) | 0, w = b.width / 8;
    await p.mouse.click(b.x + (flipped ? 7 - f : f) * w + w / 2, b.y + (flipped ? r : 7 - r) * w + w / 2);
  };
  const ready = () => p.waitForFunction(() => { const S = window.__hc && window.__hc.S(); return S && S.pz && S.pz.step >= 1 && !S.pz.busy; });
  const pieces = () => p.$$eval('#game .board .pcs > *', x => x.length);
  const play = u => p.evaluate(u => window.__hc.varFns.playUci(u, 'human'), u);
  const solveRest = async () => {
    for (let i = 0; i < 4; i++) {
      const z = await p.evaluate(() => { const z = window.__hc.S().pz; return { done: z.done, mv: z.p.s[z.step] }; });
      if (z.done) return;
      await play(z.mv); await p.waitForTimeout(950);
    }
  };
  const home = async () => { await p.evaluate(() => localStorage.removeItem('hc_view')); await p.goto(BASE + '/index.html'); await p.waitForSelector('#bnav [data-tab=pz]', { state: 'visible' }); await p.click('[data-tab=pz]'); await p.waitForSelector('[data-act=trn-streak]'); };
  const openFork = async n => { await p.click('.pzsec[data-i="0"] summary'); await p.click('[data-act=pzth][data-id=fork]'); await p.click('.pzlist .pzc[data-n="' + n + '"]'); await ready(); };

  await p.goto(BASE + '/index.html'); await p.waitForSelector('#bnav .bt');
  await p.click('[data-tab=pz]'); await p.waitForSelector('.pzsec');
  const order = await p.evaluate(() => { const h = document.querySelector('#home').innerHTML; return [h.indexOf('id="pzdb"'), h.indexOf('trn-streak'), h.indexOf('pzhalf')]; });
  chk(order[0] >= 0 && order[0] < order[1], 'themes above the training rows ' + order);
  chk(await p.$$eval('[data-act^=trn-], [data-act=go-coord]', x => x.length) === 4, 'four training rows');
  await p.screenshot({ path: '../shots14/train-tab.png', fullPage: true });

  /* coordinates */
  await p.click('[data-act=go-coord]'); await p.waitForSelector('#coBox .coseg');
  await p.screenshot({ path: '../shots14/co-setup.png' });
  await p.click('[data-act=co-start]'); await p.waitForSelector('#coBoard .sq');
  let name = await p.textContent('#coAsk .cosq'); await tap('#coBoard', name, false); await p.waitForTimeout(350);
  chk(await p.textContent('#coScore') === '1', 'right square counts');
  name = await p.textContent('#coAsk .cosq'); await tap('#coBoard', name === 'a1' ? 'h8' : 'a1', false); await p.waitForTimeout(900);
  chk(await p.textContent('#coScore') === '1', 'wrong square does not count');
  await p.screenshot({ path: '../shots14/co-run.png' });
  await p.click('[data-act=co-quit]');
  await p.click('[data-act=co-side][data-k=b]'); await p.click('[data-act=co-mode][data-k=name]'); await p.click('[data-act=co-start]');
  await p.waitForSelector('#coChoices .btn');
  chk(await p.$$eval('#coChoices .btn', x => x.length) === 4, 'four choices');
  const sel = await p.evaluate(() => { const els = [...document.querySelectorAll('#coBoard .sq')]; return els.findIndex(e => /sel/.test(e.className)); });
  chk(sel >= 0, 'asked square is marked ' + sel);
  if (sel >= 0) { await p.click('#coChoices [data-k="' + sel + '"]'); await p.waitForTimeout(350); chk(await p.textContent('#coScore') === '1', 'right name counts'); }
  await p.screenshot({ path: '../shots14/co-name.png' });
  await p.waitForSelector('.coend', { timeout: 36000 });
  let co = await ls('hc_coord'); chk(co.best.name === 1 && co.log[0].ok === 1 && co.black, 'session saved ' + JSON.stringify(co));
  await p.click('.coend [data-act=co-quit]'); chk((await p.textContent('#coBox')).includes('أفضل نتيجة'), 'best shown');
  await p.click('#home .subback'); await p.waitForSelector('[data-act=trn-streak]');

  /* rating and mistakes */
  await openFork(1);
  chk((await p.textContent('.pzrl')).includes('1500'), 'rating line');
  await solveRest(); await p.waitForSelector('.pzcard');
  let r = await ls('hc_pzr'); chk(r && r.n === 1 && r.r > 1500, 'rated win ' + JSON.stringify(r));
  chk((await p.textContent('.pzrl')).includes('+'), 'delta shown');
  await home(); await openFork(0);
  await play('a2a3'); await p.waitForTimeout(1000);
  let r2 = await ls('hc_pzr'); chk(r2.n === 2 && r2.r < r.r, 'rated loss ' + JSON.stringify(r2));
  await solveRest(); await p.waitForSelector('.pzcard');
  chk((await ls('hc_pzr')).n === 2, 'counted once');
  chk((await ls('hc_pzmist')).map(x => x.i).join() === 'aaaaa', 'mistake queued');
  await home(); chk((await p.textContent('[data-act=trn-mist]')).includes('1'), 'pending count');
  await p.click('[data-act=trn-mist]'); await ready();
  let s = await S(); chk(s.mist && s.id === 'aaaaa', 'mistake session ' + JSON.stringify(s));
  await solveRest(); await p.waitForSelector('[data-pzdb=mistnext]');
  chk((await ls('hc_pzmist')).length === 0, 'removed after a clean solve');
  await p.click('[data-pzdb=mistnext]'); await p.waitForSelector('#dlg[open]'); chk((await p.textContent('#dlg')).includes('1/1'), 'session summary');
  await p.click('#dlg[open] .btn.pri');
  await p.waitForSelector('[data-tab=pz]', { state: 'visible' });

  /* input modes: blindfold */
  await home(); await openFork(1);
  chk(await pieces() > 0, 'pieces drawn');
  await p.click('#rail [data-act=trn-input]'); await p.click('#dlg[open] [data-in=blind]'); await p.waitForTimeout(400);
  chk(await pieces() === 0, 'blindfold: empty board');
  chk(await p.$$eval('.pzpcs', x => x.length) === 2, 'piece lists');
  await p.screenshot({ path: '../shots14/pz-blind.png' });
  await tap('#game .board', 'a1', false); await tap('#game .board', 'h8', false);
  chk((await p.textContent('body')).includes('مش قانونية') && (await S()).n === 1, 'illegal move refused');
  await tap('#game .board', 'a1', false); await tap('#game .board', 'a8', false); await p.waitForTimeout(950);
  chk((await S()).n === 3, 'move entered without seeing pieces ' + JSON.stringify(await S()));
  await p.click('#rail [data-act=trn-input]'); await p.click('#dlg[open] [data-in=fixed]'); await p.waitForTimeout(300);
  chk(await pieces() > 0, 'fixed board shows the first position');
  chk((await p.textContent('.pzrl ~ .note, .pzbn')).includes('الرقعة ثابتة'), 'fixed note');
  await p.screenshot({ path: '../shots14/pz-fixed.png' });
  await p.evaluate(() => localStorage.setItem('hc_pzin', '"normal"'));

  /* streak */
  await home(); await p.click('[data-act=trn-streak]'); await p.click('#dlg[open] .btn.pri'); await ready();
  s = await S(); chk(s.streak && s.mode === 'puzzle', 'streak puzzle ' + JSON.stringify(s));
  chk(!(await p.$('#rail [data-act=pzhint]')) && !(await p.$('#rail [data-act=pzshow]')) && !!(await p.$('#rail [data-act=trn-quit]')), 'streak toolbar');
  const before = await p.evaluate(() => window.__hc.S().game.boards[1].join());
  const first = await p.evaluate(() => window.__hc.S().pz.p.s[1]);
  await tap('#game .board', first.slice(0, 2), s.fl); await tap('#game .board', first.slice(2, 4), s.fl); await p.waitForTimeout(950);
  if (s.id === 'bbbbb') {
    chk((await S()).n === 3 && (await ls('hc_pzstreak')).step === 3, 'progress saved');
    await p.reload(); await ready(); s = await S(); chk(s.n === 3 && s.step === 3 && s.streak, 'entered moves kept after reload ' + JSON.stringify(s));
    await solveRest();
  }
  await p.waitForSelector('[data-pzdb=stknext]');
  let st = await ls('hc_pzstreak'); chk(st.cur === 1 && st.best === 1, 'streak counts ' + JSON.stringify(st));
  chk((await ls('hc_pzr')).n === 2, 'streak is unrated');
  await p.click('[data-pzdb=stknext]'); await p.waitForTimeout(600); await ready();
  await play((await S()).id === 'aaaaa' ? 'a2a3' : 'g1h1'); await p.waitForSelector('#dlg[open]', { timeout: 4000 });
  chk((await p.textContent('#dlg')).includes('انتهت السلسلة'), 'one mistake ends it');
  await p.screenshot({ path: '../shots14/streak-over.png' });
  st = await ls('hc_pzstreak'); chk(!st.on && st.cur === 0 && st.best === 1, 'best kept ' + JSON.stringify(st));
  await p.click('#dlg[open] .btn:not(.pri)'); await p.waitForTimeout(3200);
  chk((await S()).done, 'solution shown');

  /* evaluation */
  await home(); await p.click('[data-act=trn-eval]'); await p.waitForSelector('#evRange', { timeout: 8000 });
  await p.click('[data-pzdb=evplus]'); chk(await p.textContent('#evNum') === '+0.1', 'step button');
  await p.fill('#evRange', '2.5'); chk(await p.textContent('#evNum') === '+2.5' && (await p.textContent('#evSide')).includes('الأبيض'), 'slider');
  await p.screenshot({ path: '../shots14/eval-ask.png' });
  await p.click('[data-pzdb=evsend]'); await p.waitForSelector('[data-pzdb=evnext]', { timeout: 30000 });
  chk((await p.textContent('.evbn')).includes('التقييم الصح'), 'answer shown');
  chk((await ls('hc_evr')).n === 1 && (await ls('hc_evstat')).n === 1, 'evaluation rating saved');
  await p.screenshot({ path: '../shots14/eval-done.png' });
  await p.reload(); await p.waitForSelector('#evRange', { timeout: 10000 }).then(() => chk(true, 'reload keeps the position'), () => chk(false, 'reload keeps the position'));
  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.split('\n').slice(0, 6).join(' ')); process.exit(1); });
