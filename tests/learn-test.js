const { chromium } = require('playwright');
(async () => {
  let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const PORT = process.env.PORT || 8765, SHOTS = '/home/claude/work/shots14/';
  require('fs').mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9'; if (!localStorage.getItem('hc_settings')) localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + PORT + '/index.html'); await p.waitForSelector('#bnav .bt');
  const htab = () => p.$eval('#home', e => e.dataset.htab);
  const on = () => p.$eval('#bnav .bt.on', e => e.dataset.tab);
  const S = f => p.evaluate(f);
  const banner = () => p.$eval('.lrnbn', e => e.innerText.replace(/\s+/g, ' '));
  const click = async (uci) => {
    const fr = uci.slice(0, 2), to = uci.slice(2, 4);
    const pt = await p.evaluate(([a, z]) => {
      const bd = document.querySelector('#board'), r = bd.getBoundingClientRect(), fl = window.__hc.S().flipped;
      const xy = s => { let f = s.charCodeAt(0) - 97, k = +s[1] - 1; if (fl) { f = 7 - f; k = 7 - k; } return [r.left + (f + .5) * r.width / 8, r.top + (7 - k + .5) * r.height / 8]; };
      bd.scrollIntoView({ block: 'center' }); const r2 = bd.getBoundingClientRect();
      const xy2 = s => { let f = s.charCodeAt(0) - 97, k = +s[1] - 1; if (fl) { f = 7 - f; k = 7 - k; } return [r2.left + (f + .5) * r2.width / 8, r2.top + (7 - k + .5) * r2.height / 8]; };
      return [xy2(a), xy2(z)];
    }, [fr, to]);
    await p.mouse.click(pt[0][0], pt[0][1]); await p.waitForTimeout(80); await p.mouse.click(pt[1][0], pt[1][1]); await p.waitForTimeout(150);
  };

  await p.click('[data-tab=learn]');
  chk(await p.$$eval('#home .lrow', x => x.map(e => e.dataset.act).join(',')) === 'go-op,go-tr,rules', 'learn rows');
  await p.screenshot({ path: SHOTS + 'learn.png' });

  /* openings */
  await p.click('#home [data-act=go-op]'); await p.waitForSelector('#lrnBox .lrow');
  chk(await p.$$eval('#lrnBox .lrow', x => x.length) === 120, '120 families');
  chk(await on() === 'learn', 'nav on learn');
  await p.screenshot({ path: SHOTS + 'op-list.png' });
  await p.fill('.lrnq', 'sicilian def'); await p.waitForTimeout(100);
  const n = await p.$$eval('#lrnBox .lrow', x => x.map(e => e.dataset.k));
  chk(n.length >= 1 && n.includes('Sicilian Defense'), 'search ' + n);
  await p.click('#lrnBox [data-k="Sicilian Defense"]'); await p.waitForSelector('#lrnBox .lrncard');
  await p.waitForSelector('#lrnBox .lrncard .wdb');
  await p.screenshot({ path: SHOTS + 'op-family.png' });
  chk(await htab() === 'opf' && await on() === 'learn', 'family page');
  await p.click('#lrnBox [data-act=lrn-start]'); await p.waitForSelector('.lrnbn'); await p.waitForTimeout(500);
  await p.screenshot({ path: SHOTS + 'op-lesson.png', fullPage: true });
  let row = await S(() => { const l = window.__hc.S().pz.lrn; return window.__hc.lrn.openings().then(f => ({ i: l.i, r: f[l.fam].rows[l.i] })); });
  chk(row.i === 0, 'first row');
  chk(await S(() => !!window.__hc.S().pz.hint), 'hint arrow shown');
  const legalOther = row.r.side === 'w' ? 'a2a3' : 'a7a6';
  await click(legalOther); await p.waitForTimeout(1100);
  chk(await S(() => window.__hc.S().game.moves.length) === 0, 'wrong move taken back');
  await click(row.r.move); await p.waitForTimeout(300);
  chk((await banner()).includes('صح'), 'right ' + await banner());
  await p.screenshot({ path: SHOTS + 'op-right.png', fullPage: true });
  await p.click('#rail [data-act=lrn-test]'); await p.waitForTimeout(300);
  chk(await S(() => !window.__hc.S().pz.hint), 'test mode hides arrow');
  chk(!(await banner()).includes(row.r.move_san), 'test mode hides move');
  await click(row.r.move); await p.waitForTimeout(300); chk((await banner()).includes('صح'), 'test right');
  await p.click('#rail [data-act=lrn-next]'); await p.waitForTimeout(300);
  chk(await S(() => window.__hc.S().pz.lrn.i) === 1, 'next position');
  await p.click('#rail [data-act=lrn-test]'); await p.waitForTimeout(200);
  await p.reload(); await p.waitForSelector('.lrnbn', { timeout: 8000 }).catch(() => {});
  chk(await S(() => window.__hc.S() && window.__hc.S().pz.lrn.i) === 1, 'reload keeps lesson');
  await p.click('#gBack'); await p.waitForTimeout(300);
  chk(await htab() === 'opf', 'home returns to family ' + await htab());
  chk((await p.$eval('#lrnBox', e => e.innerText)).includes('1/25'), 'progress counted');
  await p.click('#home .subback'); chk(await htab() === 'op', 'back to list');
  await p.goBack(); await p.waitForTimeout(200); chk(await htab() === 'learn', 'system back to learn ' + await htab());
  await p.click('#home [data-act=go-op]'); await p.waitForSelector('#lrnBox .lrow');
  await p.fill('.lrnq', 'anderssen'); await p.click('#lrnBox [data-k="Anderssen\'s Opening"]'); await p.waitForSelector('#lrnBox .lrncard');
  chk(await p.$('#lrnBox [data-act=lrn-start]') === null && (await p.$eval('#lrnBox', e => e.innerText)).includes('مفيش مواضع'), 'empty family');
  await p.screenshot({ path: SHOTS + 'op-empty.png' });
  await p.click('#lrnBox [data-act=lrn-board]'); await p.waitForTimeout(600);
  chk((await p.$eval('#opline', e => e.innerText)).includes("Anderssen"), 'name on analysis board');

  /* traps */
  await p.click('#gBack'); await p.waitForTimeout(200);
  if (await p.$('#dlg[open]')) await p.click('#dlg .btn.danger');
  await p.click('[data-tab=learn]'); await p.click('#home [data-act=go-tr]'); await p.waitForSelector('#lrnBox .lrow');
  chk(await p.$$eval('#lrnBox .lrow', x => x.length) === 120, '120 traps');
  await p.screenshot({ path: SHOTS + 'tr-list.png' });
  const all = await S(() => window.__hc.lrn.traps().then(l => l.map(t => {
    const line = window.__hc.lrn.line(t.moves); if (!line) return 'parse ' + t.i;
    window.__hc.enter({ mode: 'analysis', v: 'f' }, line);
    const g = window.__hc.S().game;
    return g.moves.length === line.length && window.__hc.lrn.key(g.pos.toFEN()) === window.__hc.lrn.key(t.fen) ? '' : 'fen ' + t.i + ' ' + t.name;
  }).filter(Boolean)));
  chk(all.length === 0, 'all traps replay ' + all.slice(0, 5).join(' | '));
  await p.reload(); await p.waitForSelector('#bnav .bt'); await p.waitForTimeout(300);
  if (await p.$eval('#game', e => !e.hidden)) { await p.click('#gBack'); if (await p.$('#dlg[open]')) await p.click('#dlg .btn.danger'); }
  await p.click('[data-tab=learn]'); await p.click('#home [data-act=go-tr]'); await p.waitForSelector('#lrnBox .lrow');
  await p.fill('.lrnq', 'scholar'); await p.click('#lrnBox [data-act=lrn-tr]'); await p.waitForSelector('.lrnbn'); await p.waitForTimeout(300);
  chk((await banner()).includes('0/7'), 'view start ' + await banner());
  await p.click('#navrow [aria-label=next]'); await p.waitForTimeout(250);
  chk((await banner()).includes('1/7') && await S(() => window.__hc.S().viewPly) === 1, 'step');
  await p.screenshot({ path: SHOTS + 'tr-view.png', fullPage: true });
  /* practise: fall into it */
  await p.click('#rail [data-act=lrn-play]'); await p.waitForTimeout(1200);
  chk(await S(() => window.__hc.S().game.moves.length === 1 && window.__hc.S().flipped), 'trap side moved first');
  await click('d7d5'); await p.waitForTimeout(1100);
  chk(await S(() => window.__hc.S().game.moves.length) === 1, 'off-line move taken back');
  chk(await S(() => !!window.__hc.S().pz.hint), 'line move shown');
  await click('e7e5'); await p.waitForTimeout(800);
  await click('b8c6'); await p.waitForTimeout(800);
  await click('g8f6'); await p.waitForTimeout(1500);
  chk((await banner()).includes('غلطت هنا'), 'mistake ' + await banner());
  chk(await S(() => window.__hc.S().game.moves.length) === 7, 'trap completed');
  await p.screenshot({ path: SHOTS + 'tr-fell.png', fullPage: true });
  await p.click('#rail [data-act=lrn-where]'); await p.waitForTimeout(200);
  chk(await S(() => window.__hc.S().viewPly) === 6, 'show mistake');
  /* solve */
  await p.click('#rail [data-act=lrn-view]'); await p.waitForTimeout(300);
  await p.click('#rail [data-act=lrn-solve]'); await p.waitForTimeout(3600);
  chk(await S(() => window.__hc.S().game.moves.length) === 5, 'solve pre moves ' + await S(() => window.__hc.S().game.moves.length));
  await p.screenshot({ path: SHOTS + 'tr-solve.png', fullPage: true });
  await p.click('#rail [data-act=lrn-show]'); chk(await S(() => window.__hc.S().pz.hint) === 'g7g6', 'solution arrow');
  await click('g7g6'); await p.waitForTimeout(300);
  chk((await banner()).includes('صح'), 'solved ' + await banner());
  await p.click('#rail [data-act=lrn-tnext]'); await p.waitForTimeout(600);
  chk(await S(() => window.__hc.S().pz.lrn.k) === 1, 'next trap');
  await p.click('#gBack'); await p.waitForTimeout(300); chk(await htab() === 'tr', 'home returns to traps');
  await p.click('#lrnBox .lrow[data-k="0"]').catch(() => {});

  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await b.close(); process.exit(bad ? 1 : 0);
})();
