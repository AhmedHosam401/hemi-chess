/* 17 Dec: the evaluation chart (marker, tap), the table of 11 classes with Tricky, game rating + advanced stats, the time of each move in the analysis, the side line that lightens the board */
const { chromium } = require('playwright');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9199'; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); });
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.HCX, null, { timeout: 15000 });

  /* the pure helpers */
  const u = await pg.evaluate(() => { const X = window.__hc.HCX; const tc = { base: 300, inc: 0 };
    return [X.clockAt(tc, [300, 300, 297, 295, 290, 288], 0, 'w'), X.clockAt(tc, [300, 300, 297, 295, 290, 288], 3, 'w'), X.clockAt(tc, [300, 300, 297, 295, 290, 288], 4, 'b'), X.clockAt(tc, [300, 300, 297, 295, 290, 288], 6, 'w'), X.clockAt(tc, null, 5, 'w'),
      X.clToStr([300, 300, 297]), JSON.stringify(X.clFromStr('300 300 297')), String(X.clFromStr('a b')), JSON.stringify(X.clFromStamps(tc, [0, 1000, 2000, 5000, 6000], 5))]; });
  ok(u[0] === 300 && u[1] === 297 && u[2] === 295 && u[3] === 290 && u[4] === 300, 'clockAt: the time of a side after n plies (' + u.slice(0, 5) + ')');
  ok(u[5] === '300 300 297' && u[6] === '[300,300,297]' && u[7] === 'null', 'the move times as a line of numbers and back');
  ok(u[8] === '[300,300,299,297,298]', 'the move times from the stamps of the moves ' + u[8]);

  /* a long game (random legal moves), with a time per move */
  const mv = await pg.evaluate(() => {
    window.__hc.enter({ mode: 'analysis', v: 'f', ana: true }, []); const g = window.__hc.S().game; let seed = 7, out = [];
    for (let i = 0; i < 44; i++) { const lm = g.pos.legalMoves(); if (!lm.length || g.result) break; seed = (seed * 1103515245 + 12345) & 0x7fffffff; const m = lm[seed % lm.length]; const u = g.core.uci(m); g.play(u); out.push(u); }
    return out;
  });
  ok(mv.length >= 36, 'a game of ' + mv.length + ' plies');
  await pg.evaluate(mv => { const cl = []; let w = 300, b = 300; mv.forEach((m, k) => { if (k % 2 === 0) { if (k >= 2) w -= 3 + (k % 5); cl.push(w); } else { if (k >= 2) b -= 4 + (k % 3); cl.push(b); } });
    window.__hc.varFns.openReview({ id: 77, ts: Date.now(), mode: 'cpu', level: 3, names: { w: 'Sara', b: 'Omar' }, me: 1, moves: mv, result: '1-0', reason: 'resign', tc: { base: 300, inc: 0, cat: 'blitz' }, cl, review: null, v: 'f' }); }, mv);
  await pg.waitForSelector('#rvPanel .rvtb', { timeout: 150000 }); await pg.waitForTimeout(500);

  const rows = await pg.evaluate(() => [...document.querySelectorAll('#rvPanel .rvr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  ok(rows.length === 11, 'the table has 11 rows (' + rows.length + ')');
  ok(/Great/.test(rows[1]) && /Tricky/.test(rows[2]) && /Best/.test(rows[3]) && /Blunder/.test(rows[10]), 'Tricky sits between Great and Best: ' + rows.slice(1, 4).map(r => r.replace(/[0-9 ]/g, '')).join(' / '));
  ok(await pg.evaluate(() => !document.querySelector('#rvPanel .rvax') && !!document.querySelector('#rvPanel .rvch .rvz') && !!document.querySelector('#rvPanel .rvch .rvcl') && !!document.querySelector('#rvPanel .rvch .rvcd')), 'the chart: no numbers, the middle line, the red marker with its circle');
  const css = await pg.evaluate(() => { const c = document.querySelector('#rvPanel .rvch'), cs = getComputedStyle(c), cl = getComputedStyle(document.querySelector('#rvPanel .rvcl')), z = getComputedStyle(document.querySelector('#rvPanel .rvz')), a = getComputedStyle(document.querySelector('#rvPanel .rva')); return [Math.round(c.getBoundingClientRect().height), cs.backgroundColor, cl.backgroundColor, cl.width, a.fill, z.stroke, z.strokeWidth, getComputedStyle(document.querySelector('#rvPanel .rvcd')).width]; });
  ok(css[0] === 80 && css[1] === 'rgb(75, 72, 71)' && css[2] === 'rgb(229, 52, 43)' && css[3] === '2px' && css[4] === 'rgb(241, 241, 241)' && css[5] === 'rgb(140, 138, 136)' && css[6] === '2px' && css[7] === '8px', 'the chart measures and colours: ' + css.join(' | '));
  const stats = await pg.evaluate(() => ({ rate: [...document.querySelectorAll('#rvPanel .rvgr .rvacc b')].map(e => e.textContent), rows: document.querySelectorAll('#rvPanel .rvsr').length, lab: [...document.querySelectorAll('#rvPanel .rvslb')].map(e => e.textContent).join('|') }));
  ok(stats.rate.length === 2 && stats.rate.every(x => /^\d+$/.test(x) && +x % 50 === 0), 'the game rating of each player: ' + stats.rate);
  ok(stats.rows === 4 && stats.lab === 'الافتتاحية|التكتيكات|الاستراتيجية|النهايات', 'the four advanced stats: ' + stats.lab);

  /* a tap on the chart moves the marker; the analysis opens where it is */
  const box = await pg.evaluate(() => { const r = document.querySelector('#rvPanel .rvch').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await pg.mouse.click(box[0] + box[2] * 0.5, box[1] + box[3] / 2); await pg.waitForTimeout(300);
  const vp = await pg.evaluate(() => window.__hc.S().viewPly), N = mv.length;
  ok(Math.abs(vp - N / 2) <= 1, 'a tap in the middle of the chart goes to ply ' + vp + ' of ' + N);
  const mk = await pg.evaluate(() => parseFloat(document.querySelector('#rvPanel .rvcl').style.left));
  ok(Math.abs(mk - vp / N * 100) < 0.5, 'the marker follows (' + mk.toFixed(1) + '%)');
  await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(250);
  ok(await pg.evaluate(v => window.__hc.S().viewPly === v + 1, vp) || await pg.evaluate(v => window.__hc.S().viewPly === v - 1, vp), 'the arrow keys move the marker too');
  const vp2 = await pg.evaluate(() => window.__hc.S().viewPly);
  await pg.click('#rvPanel [data-act=rvana]'); await pg.waitForTimeout(800);
  ok(await pg.evaluate(v => window.__hc.S().viewPly === v && !window.__hc.S().rvScr, vp2), 'the analysis opens at the ply of the marker');

  /* the time of the move on view */
  const clk = () => pg.evaluate(() => ({ w: document.querySelector('#pbBot .clk, #pbTop .clk') ? [...document.querySelectorAll('#pbTop .clk, #pbBot .clk')].map(e => e.dataset.c + '=' + e.textContent).join(' ') : 'none', ply: window.__hc.S().viewPly }));
  const want = () => pg.evaluate(() => { const S = window.__hc.S(), X = window.__hc.HCX, f = c => X.fmtClock(X.clockAt(S.rec.tc, S.rec.cl, S.viewPly, c) * 1000); return 'w=' + f('w') + ' b=' + f('b'); });
  let c1 = await clk(), w1 = await want();
  ok(c1.w !== 'none' && c1.w.split(' ').sort().join(' ') === w1.split(' ').sort().join(' '), 'analysis clocks show the time of ply ' + c1.ply + ': ' + c1.w);
  await pg.evaluate(() => window.__hc.goPly(0)); await pg.waitForTimeout(200);
  let c0 = await clk(); ok(/w=5:00/.test(c0.w) && /b=5:00/.test(c0.w), 'at the start both show the time the game began with (' + c0.w + ')');
  await pg.evaluate(n => window.__hc.goPly(n), N); await pg.waitForTimeout(200);
  let cN = await clk(); ok(cN.w !== c0.w && cN.w !== c1.w, 'the clocks change with the moves (' + cN.w + ')');

  /* a side line: the squares get lighter (24%), the pieces stay as they are */
  await pg.evaluate(() => window.__hc.goPly(4)); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => !document.querySelector('#gamewrap.vrl') && getComputedStyle(document.querySelector('#board .sqs'), '::after').content === 'none'), 'on the played line the board has no layer');
  const side = await pg.evaluate(() => { const S = window.__hc.S(); S.vr || window.__hc.varFns.forkHere(); const lm = S.game.pos.legalMoves(), u = S.game.core.uci(lm[lm.length - 1]); window.__hc.varFns.playUci(u, 'test'); return u; });
  await pg.waitForTimeout(500);
  const lay = await pg.evaluate(() => { const b = document.querySelector('#board .sqs'), cs = getComputedStyle(b, '::after'); return [!!document.querySelector('#gamewrap.vrl'), cs.backgroundColor, cs.position, cs.zIndex]; });
  ok(lay[0] && lay[1] === 'rgba(255, 255, 255, 0.24)' && lay[2] === 'absolute', 'in a side line the squares get a white layer of 24%, under the pieces: ' + lay.join(' | '));
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#rail .rb')].find(x => x.dataset.act === 'undo'); b && b.click(); }); await pg.waitForTimeout(300);
  await br.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
