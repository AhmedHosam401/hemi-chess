/* 20 Dec: the mode lobby (picture shared-A) and its new-room dialog (shared-B) */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9177), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const db = await mock.create(MP, { halfchess: { users: { alice: { name: 'Alice' } }, quad: {}, mq: {} } });
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); }, [MP, THEME]);
  const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForSelector('#bnav [data-tab=modes]'); await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
  await pg.click('.bcard[data-board=f] .bgame[data-g=alli]'); await pg.waitForSelector('[data-mm=find]'); await pg.waitForTimeout(500);
  const txt = sel => pg.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => null);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth) === 360, 'no sideways overflow');
  ok(await pg.$eval('.top .hsize', e => getComputedStyle(e).display === 'none').catch(() => true), 'no board chip in the header of a lobby');
  ok(await txt('.dtitle b') === 'شطرنج التحالف' && /2 ضد 2 على 8×8/.test(await txt('.dtitle span')), 'title and sub line: ' + await txt('.dtitle'));
  ok((await txt('.brow')).replace(/[\u2066\u2069]/g, '') === '8×8 تغيير', 'folded board row: ' + await txt('.brow'));
  const pri = await pg.$eval('.menu .mcard.pri', e => { const r = e.getBoundingClientRect(), m = document.querySelector('.menu').getBoundingClientRect(); return { bg: getComputedStyle(e).backgroundColor, full: Math.abs(r.width - m.width) < 2 }; });
  ok(pri.full && (THEME === 'dark' ? pri.bg === 'rgb(129, 182, 76)' : pri.bg === 'rgb(95, 143, 58)'), 'the main card is full width and green: ' + pri.bg);
  const small = await pg.$$eval('.menu .mcard:not(.pri)', es => es.map(e => ({ t: e.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(e.getBoundingClientRect().width), y: Math.round(e.getBoundingClientRect().top) })));
  ok(small.length === 2 && small[0].y === small[1].y && /ادخل غرفة بالكود/.test(small.map(x => x.t).join()) && /ابحث عن لاعبين نفس إعداداتك/.test(small.map(x => x.t).join()), 'two small cards side by side: ' + JSON.stringify(small.map(x => x.t)));
  ok(await pg.evaluate(() => { const m = document.querySelector('.menu'), t = document.querySelector('.dtile'); return m.nextElementSibling === t; }), 'the rating line comes right after the cards');
  ok(/^تقييمك 1200\?/.test(await txt('.dtile')), 'rating line: ' + await txt('.dtile'));
  const order = await pg.$$eval('.dtile .wdl > *', es => es.filter(e => e.tagName === 'B').map(e => e.getBoundingClientRect().left)); ok(order.length === 3 && order[0] > order[1] && order[1] > order[2], 'wins on the right, losses on the left');
  const wsz = await pg.$eval('.dtile .wdl b', e => parseFloat(getComputedStyle(e).fontSize)); ok(wsz < 22, 'the three numbers are small: ' + wsz + 'px');
  /* the board row opens */
  await pg.click('.brow'); await pg.waitForSelector('.bpanel');
  ok(await txt('.bdone') === 'تم' && (await pg.$$('.bsz button')).length === 2 && !(await pg.$('.bshapes')), 'open: size, done button, no shapes on 8x8');
  await pg.click('.bsz button:nth-child(2)'); await pg.waitForSelector('.bshapes');
  const shp = await pg.$$eval('.bshape > span:last-child', es => es.map(e => e.innerText.trim())); ok(shp.length === 3 && shp.join('|') === 'الساحة|الملتقى|المروحة', 'three shapes: ' + shp.join('|') + ' count=' + shp.length);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth) === 360, 'no sideways overflow when open');
  await pg.click('.bshape[data-b=tc4]'); await pg.waitForTimeout(300);
  ok(/الملتقى/.test(await txt('.dtitle span')), 'picking a shape updates the title: ' + await txt('.dtitle span'));
  await pg.click('.bdone'); await pg.waitForSelector('.brow'); ok(/الملتقى/.test(await txt('.brow')), 'done folds the row: ' + await txt('.brow'));
  /* the new room dialog */
  await pg.click('.mcard.pri[data-q=create]'); await pg.waitForSelector('#dlg[open] .dlgx');
  ok((await pg.$$('#dlg .dact .btn')).length === 1 && await txt('#dlg .dact .btn') === 'افتح الغرفة', 'one big button');
  ok(await txt('#dlg h2') === 'غرفة جديدة | التحالف', 'title: ' + await txt('#dlg h2'));
  const xb = await pg.$eval('.dlgx', e => { const r = e.getBoundingClientRect(), b = document.querySelector('.dbox').getBoundingClientRect(); return { l: r.left - b.left, t: r.top - b.top, w: r.width }; }); ok(xb.l < 20 && xb.t < 20 && xb.w === 42, 'the X is at the top left');
  ok(/^\d+( \+ \d+)? \| \w+$/.test((await txt('#dlg .tcsum')).replace(/\s+/g, ' ')) || /\|/.test(await txt('#dlg .tcsum')), 'the clock summary line is there: ' + await txt('#dlg .tcsum'));
  await pg.click('.dlgx'); await pg.waitForTimeout(300); ok(!(await pg.$('#dlg[open]')), 'the X closes the dialog');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | ').slice(0, 200));
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
