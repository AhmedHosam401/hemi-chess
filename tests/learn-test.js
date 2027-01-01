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
  chk(await p.$$eval('#home .lrnbig', x => x.map(e => e.dataset.act).join(',')) === 'go-op,go-tr', 'learn cards');
  await p.screenshot({ path: SHOTS + 'learn.png' });

  /* openings */
  await p.click('#home [data-act=go-op]'); await p.waitForSelector('#lrnBox .opcard');
  chk(await p.$$eval('#lrnBox .opcard', x => x.length) === 16, 'first page of cards');
  chk(await p.$('#lrnDaily .opdaily') !== null && await p.$('#lrnDaily [data-act=lrn-daily]') === null, 'no workout yet');
  chk(await on() === 'learn', 'nav on learn');
  await p.click('#home [data-act=lrn-more]'); await p.waitForTimeout(150);
  chk(await p.$$eval('#lrnBox .opcard', x => x.length) === 32, 'show more');
  const sides = await S(() => window.__hc.lrn.openings().then(f => Object.keys(f).map(n => f[n].start_fen.split(' ')[1])));
  chk(sides.length === 120, '120 families');
  await p.click('#home [data-act=lrn-side][data-k=b]'); await p.waitForTimeout(150);
  chk(await p.$('#lrnBox [data-k="Sicilian Defense"]') !== null, 'sicilian is for black');
  chk(await p.$('#lrnBox [data-k="Italian Game"]') === null, 'italian is not for black');
  await p.click('#home [data-act=lrn-side][data-k=w]'); await p.waitForTimeout(150);
  chk(await p.$('#lrnBox [data-k="Italian Game"]') !== null, 'italian is for white');
  await p.screenshot({ path: SHOTS + 'op-list.png' });
  /* every line of every opening is legal and ends after at least one move of its owner */
  const bad_lines = await S(() => window.__hc.lrn.both().then(a => { const f = a[0]; let lines = 0, empty = [], broken = []; Object.keys(f).forEach(n => { const l = f[n].rows.length ? window.__hc.lrn.lines(n) : []; if (!l.length) empty.push(n); lines += l.length; l.forEach(x => { if (!x.rows.length || x.key.split(' ').length !== x.rows.length) broken.push(n); }); }); return { lines, empty: empty.length, broken: broken.length }; }));
  console.log('lines', JSON.stringify(bad_lines));
  chk(bad_lines.lines > 500 && bad_lines.broken === 0 && bad_lines.empty < 30, 'lines built ' + JSON.stringify(bad_lines));
  await p.fill('.lrnq', 'sicilian def'); await p.waitForTimeout(100);
  const n = await p.$$eval('#lrnBox .opcard', x => x.map(e => e.dataset.k));
  chk(n.length >= 1 && n.includes('Sicilian Defense'), 'search ' + n);
  await p.click('#lrnBox [data-k="Sicilian Defense"]'); await p.waitForSelector('#lrnBox .lrncard');
  await p.waitForSelector('#lrnBox .lrncard .wdb');
  chk(await htab() === 'opf' && await on() === 'learn', 'family page');
  chk(await p.$$eval('#lrnBox .opunit', x => x.length) >= 2, 'sections');
  await p.screenshot({ path: SHOTS + 'op-family.png' });
  await p.click('#lrnBox [data-act=lrn-tab][data-k=var]'); await p.waitForTimeout(150);
  chk(await p.$$eval('#lrnBox .opsec', x => x.length) >= 2, 'variations tab');
  await p.click('#lrnBox [data-act=lrn-tab][data-k=traps]'); await p.waitForTimeout(150);
  chk(await p.$$eval('#lrnBox [data-act=lrn-tr]', x => x.length) >= 1, 'traps of the opening');
  await p.screenshot({ path: SHOTS + 'op-traps.png' });
  await p.click('#lrnBox [data-act=lrn-tab][data-k=path]'); await p.waitForTimeout(150);
  await p.click('#lrnBox [data-act=lrn-start]'); await p.waitForSelector('.lrnbn'); await p.waitForTimeout(1200);
  await p.screenshot({ path: SHOTS + 'op-lesson.png', fullPage: true });
  const lesson = () => S(() => { const l = window.__hc.S().pz.lrn; return { t: l.t, li: l.li, stage: l.stage, moves: (l.rows || []).map(r => r.move), sides: (l.rows || []).map(r => r.side), fam: l.fam }; });
  let line = await lesson();
  chk(line.li === 0 && line.stage === 'learn', 'first line in learn stage');
  chk(await S(() => window.__hc.S().flipped && window.__hc.S().humanColor === -1), 'black plays from below');
  const at = () => S(() => window.__hc.S().game.moves.length);
  const wrongFor = m => m === 'a7a6' ? 'h7h6' : 'a7a6';
  const playLine = async (wrongFirst) => {
    let did = false;
    for (let guard = 0; guard < 40; guard++) {
      await p.waitForFunction(() => !window.__hc.S().pz.busy);
      const k = await at(); if (k >= line.moves.length) break;
      if (line.sides[k] !== 'b') { await p.waitForTimeout(200); continue; }
      if (wrongFirst && !did) {
        did = true;
        await click(wrongFor(line.moves[k])); await p.waitForTimeout(1100);
        chk(await at() === k, 'wrong move taken back');
        chk(await S(() => !!window.__hc.S().pz.hint), 'arrow after mistake');
      }
      await click(line.moves[k]); await p.waitForTimeout(350);
    }
  };
  const playCards = async (wrongFirst, shot) => {
    let did = false, n = 0;
    for (let guard = 0; guard < 80; guard++) {
      await p.waitForFunction(() => window.__hc.S().pz.fin || (!window.__hc.S().pz.busy && !window.__hc.S().pz.done));
      if (await S(() => !!window.__hc.S().pz.fin)) return n;
      const c = await S(() => window.__hc.S().pz.lrn.c);
      if (shot && n === 0) await p.screenshot({ path: SHOTS + shot, fullPage: true });
      if (wrongFirst && !did) { did = true; await click(wrongFor(c.u)); await p.waitForTimeout(1100); chk(await S(() => !!window.__hc.S().pz.hint), 'card arrow after mistake'); }
      await click(c.u); n++; await p.waitForTimeout(1100);
    }
    return n;
  };
  chk(await S(() => !!window.__hc.S().pz.hint), 'hint arrow shown');
  await playLine(true); await p.waitForTimeout(300);
  chk((await banner()).includes('من غير أسهم'), 'learned ' + await banner());
  await p.click('#rail [data-act=lrn-drill]'); await p.waitForTimeout(1200);
  chk(await S(() => !window.__hc.S().pz.hint && window.__hc.S().pz.lrn.stage === 'drill'), 'drill hides arrows');
  await playLine(false); await p.waitForTimeout(300);
  chk((await banner()).includes('حفظت الخط'), 'line stored ' + await banner());
  await p.screenshot({ path: SHOTS + 'op-learned.png', fullPage: true });
  const rec = () => S(() => { const a = JSON.parse(localStorage.getItem('hc_opln'))['Sicilian Defense']; return Object.values(a).map(r => r.m); });
  chk((await rec()).join() === '2', 'two points ' + await rec());
  /* position cards of the new line */
  await p.click('#rail [data-act=lrn-cards]'); await p.waitForTimeout(900);
  chk((await lesson()).t === 'fc', 'cards');
  await p.reload(); await p.waitForSelector('.lrnbn', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900);
  chk((await lesson()).t === 'fc', 'reload keeps the cards');
  const done = await playCards(true, 'op-card.png');
  chk(done >= 3, 'cards played ' + done);
  await p.screenshot({ path: SHOTS + 'op-cards-done.png', fullPage: true });
  chk((await banner()).includes('خلصت البطاقات'), 'cards summary ' + await banner());
  const buckets = await S(() => Object.values(JSON.parse(localStorage.getItem('hc_oppos'))).map(p => p.s).sort().join());
  chk(/2|3/.test(buckets), 'buckets ' + buckets);
  await p.click('#rail [data-act=lrn-after]'); await p.waitForTimeout(900);
  chk((await lesson()).li === 1, 'next line after cards');
  /* a run with a mistake offers to review it, then the line again */
  line = await lesson();
  if (line.stage === 'learn') { await playLine(false); await p.waitForTimeout(300); await p.click('#rail [data-act=lrn-drill]'); await p.waitForTimeout(1200); }
  line = await lesson();
  await playLine(true); await p.waitForTimeout(300);
  chk((await banner()).includes('بغلطات'), 'mistakes noted ' + await banner());
  await p.click('#rail [data-act=lrn-fix]'); await p.waitForTimeout(900);
  chk(await playCards(false) >= 1, 'mistake cards');
  await p.click('#rail [data-act=lrn-again]'); await p.waitForTimeout(1200);
  line = await lesson(); chk(line.li === 1 && line.stage === 'drill', 'line replayed');
  await p.click('#hdrBack'); await p.waitForTimeout(300);
  if (await p.$('#dlg[open]')) await p.click('#dlg .btn.danger');
  chk(await htab() === 'opf', 'home returns to family ' + await htab());
  await p.waitForSelector('#lrnBox .lrncard');
  chk((await p.$eval('#lrnBox .lrncard', e => e.innerText)).includes('1/'), 'progress counted');
  await p.screenshot({ path: SHOTS + 'op-family-done.png' });
  /* the section test */
  await p.click('#lrnBox [data-act=lrn-unittest]'); await p.waitForTimeout(900);
  chk((await lesson()).t === 'fc', 'section test'); await playCards(false);
  await p.click('#rail [data-act=lrn-leave]'); await p.waitForSelector('#lrnBox .lrncard');
  chk(await p.$('#lrnBox [data-act=lrn-test]') !== null, 'family test offered');
  /* after the waiting time the line is due: today's workout */
  chk(await p.$('#lrnBox [data-act=lrn-due]') !== null, 'unfinished line is due');
  await S(() => { const a = JSON.parse(localStorage.getItem('hc_opln')); Object.values(a).forEach(f => Object.values(f).forEach(r => r.t -= 3600e3)); localStorage.setItem('hc_opln', JSON.stringify(a)); const q = JSON.parse(localStorage.getItem('hc_oppos')); const k = Object.keys(q)[0]; q[k].s = 1; localStorage.setItem('hc_oppos', JSON.stringify(q)); });
  await p.click('#hdrBack'); await p.waitForSelector('#lrnDaily .opdaily');
  chk(await p.$('#lrnDaily [data-act=lrn-daily]') !== null, 'workout offered');
  await p.click('#home [data-act=lrn-side][data-k=b]'); await p.waitForTimeout(200);
  chk(await p.$('#lrnBox .opcard[data-k="Sicilian Defense"]') !== null && (await p.$eval('#lrnBox', e => e.innerText)).includes('بتتعلمها'), 'started openings listed first');
  await p.screenshot({ path: SHOTS + 'op-daily.png' });
  await p.click('#lrnDaily [data-act=lrn-daily]'); await p.waitForTimeout(1200);
  for (let i = 0; i < 12; i++) {
    const l = await S(() => window.__hc.S() && window.__hc.S().pz && window.__hc.S().pz.lrn && window.__hc.S().pz.lrn.t);
    if (!l) break;
    if (l === 'ln') { line = await lesson(); chk(line.stage === 'drill', 'workout hides arrows'); await playLine(false); await p.waitForTimeout(300); await p.click('#rail [data-act=lrn-sesnext]'); }
    else { await playCards(false); await p.click('#rail [data-act=lrn-sesnext]'); }
    await p.waitForTimeout(1200);
  }
  await p.waitForSelector('#lrnDaily .opsum', { timeout: 5000 }).catch(() => {});
  chk(await htab() === 'op' && await p.$('#lrnDaily .opsum') !== null, 'workout summary');
  await p.click('#home [data-act=lrn-side][data-k=w]'); await p.waitForTimeout(200);
  chk((await rec()).some(m => m >= 3), 'points rise after the wait ' + await rec());
  await p.screenshot({ path: SHOTS + 'op-summary.png' });
  await p.goBack(); await p.waitForTimeout(200); chk(await htab() === 'learn', 'system back to learn ' + await htab());
  await p.click('#home [data-act=go-op]'); await p.waitForSelector('#lrnBox .opcard');
  await p.fill('.lrnq', 'anderssen'); await p.click('#lrnBox [data-k="Anderssen\'s Opening"]'); await p.waitForSelector('#lrnBox .lrncard');
  chk(await p.$('#lrnBox [data-act=lrn-start]') === null && (await p.$eval('#lrnBox', e => e.innerText)).includes('مفيش خطوط'), 'empty family');
  await p.screenshot({ path: SHOTS + 'op-empty.png' });
  await p.click('#lrnBox [data-act=lrn-board]'); await p.waitForTimeout(600);
  chk((await p.$eval('#opline', e => e.innerText)).includes("Anderssen"), 'name on analysis board');

  /* traps */
  await p.click('#hdrBack'); await p.waitForTimeout(200);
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
  if (await p.$eval('#game', e => !e.hidden)) { await p.click('#hdrBack'); if (await p.$('#dlg[open]')) await p.click('#dlg .btn.danger'); }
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
  await p.click('#hdrBack'); await p.waitForTimeout(300); chk(await htab() === 'tr', 'home returns to traps');
  await p.click('#lrnBox .lrow[data-k="0"]').catch(() => {});

  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await b.close(); process.exit(bad ? 1 : 0);
})();
