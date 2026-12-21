/* 20 Dec: the end-of-game box: cup + title + reason | opponent + rating before/after + two buttons */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9173), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const db = await mock.create(MP, { halfchess: {} });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); }, [MP, THEME]);
  const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc, null, { timeout: 15000 });
  const txt = sel => pg.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => null);
  const game = async (res, why, moves) => {
    await pg.evaluate(() => window.__hc.startCpu(1, 'w', null, 'h')); await pg.waitForTimeout(400);
    if (moves) { await pg.evaluate(() => window.__hc.varFns.playUci('e2e4')); await pg.waitForFunction(() => window.__hc.S().game.moves.length >= 2, null, { timeout: 20000 }); }
    await pg.evaluate(([r, w]) => window.__hc.endGame(r, w), [res, why]); await pg.waitForSelector('#dlg[open] .egbox', { timeout: 5000 }); await pg.waitForTimeout(300);
  };
  const shot = n => pg.screenshot({ path: '/home/claude/work/shots12/' + n + '-' + THEME + '.png' });

  /* a win by mate */
  await game('1-0', 'checkmate', true);
  ok(await txt('.egt') === 'كسبت!', 'title: ' + await txt('.egt'));
  ok(await txt('.egs') === 'كش مات | Computer', 'reason | the opponent: ' + await txt('.egs'));
  ok(!!(await pg.$('.egic svg.egtr')), 'the cup');
  const el = await pg.$eval('.egr', e => ({ t: e.innerText.replace(/\s+/g, ' ').trim(), up: !!e.querySelector('.up'), dir: getComputedStyle(e.querySelector('.egrr')).direction })); ok(/^\d+ \+\d+ → \d+$/.test(el.t) && el.up && el.dir === 'ltr', 'rating line: ' + el.t);
  const bts = await pg.$$eval('.egb button', bs => bs.map(b => ({ t: b.innerText.trim(), pri: b.classList.contains('pri') }))); ok(bts.length === 2 && bts[0].t === 'مراجعة اللعبة' && bts[0].pri && bts[1].t === 'مباراة جديدة' && !bts[1].pri, 'two buttons, review is the main one');
  const bx = await pg.$eval('.dbox', e => { const r = e.getBoundingClientRect(); return { w: r.width, cy: r.top + r.height / 2 }; }); ok(Math.abs(bx.w - 336) < 2, 'box width is the screen minus 24: ' + bx.w); ok(Math.abs(bx.cy - 400) < 40, 'box is centred: ' + Math.round(bx.cy));
  const xb = await pg.$eval('.egx', e => { const r = e.getBoundingClientRect(); const b = document.querySelector('.dbox').getBoundingClientRect(); return { l: r.left - b.left, t: r.top - b.top }; }); ok(xb.l < 20 && xb.t < 20, 'the X is at the top left');
  await shot('endbox-win');
  /* the review button opens the review screen */
  await pg.click('.egb button[data-eg=review]'); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => window.__hc.S().mode === 'review'), 'the main button opens the review');

  /* a loss by resigning */
  await game('0-1', 'resign', true);
  ok(await txt('.egt') === 'خسرت' && await txt('.egs') === 'استسلمت', 'loss: ' + await txt('.egt') + ' / ' + await txt('.egs'));
  ok(await pg.$eval('.egic .rsq', e => e.classList.contains('loss')), 'a red square, no cup');
  ok(await pg.$eval('.egr .dn', e => /^−\d+$/.test(e.innerText.trim())).catch(() => false), 'a red minus change');
  await shot('endbox-loss');
  await pg.click('.egx'); await pg.waitForTimeout(300); ok(!(await pg.$('#dlg[open]')), 'the X closes the box');

  /* a draw */
  await game('1/2-1/2', 'repetition', true);
  ok(await txt('.egt') === 'تعادل' && await txt('.egs') === 'تكرار الوضع 3 مرات | Computer', 'draw: ' + await txt('.egt') + ' / ' + await txt('.egs'));
  await shot('endbox-draw');
  await pg.click('.egb button[data-eg=new]'); await pg.waitForTimeout(600); ok(!!(await pg.$('#dlg[open]')), 'the second button opens the new game window');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);

  /* a game cancelled with no moves: the title and one button */
  await game('1/2-1/2', 'draw', false);
  ok(!(await pg.$('.egs')) && !(await pg.$('.egr')) && (await pg.$$('.egb button')).length === 1 && await txt('.egb button') === 'مباراة جديدة', 'no moves: the title and one button');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | ').slice(0, 200));
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
