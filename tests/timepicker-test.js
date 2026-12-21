/* 20 Dec: the time picker: one summary line, class tiles with icons, minutes, increment, folded custom box */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9174), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const db = await mock.create(MP, { halfchess: { users: { alice: { name: 'Alice', created: Date.now() } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); }, [MP, THEME]);
  const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.openNewCpu, null, { timeout: 15000 });
  const txt = sel => pg.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => null);
  const all = sel => pg.$$eval(sel, es => es.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  const shot = n => pg.screenshot({ path: '/home/claude/work/shots12/' + n + '-' + THEME + '.png' });
  const tc = () => pg.evaluate(() => { const r = document.querySelector('.tcp2'); return { cat: r.dataset.cat, base: +r.dataset.base, inc: +r.dataset.inc }; });

  await pg.evaluate(() => window.__hc.openNewCpu('h')); await pg.waitForSelector('#dlg[open] .tcsum');
  ok(await txt('.tcsum') === 'بدون وقت', 'closed by default, no clock: ' + await txt('.tcsum'));
  ok(!(await pg.$('.tccats')), 'tiles are hidden while it is closed');
  await shot('time-closed');
  await pg.click('.tcsum'); await pg.waitForSelector('.tccats');
  ok((await all('.tccats button')).join('|') === 'بدون|Bullet|Blitz|Rapid|Classic', 'five tiles, none first (right): ' + (await all('.tccats button')).join('|'));
  ok((await pg.$$('.tccats svg.rti')).length === 4, 'an icon on each class tile');
  ok(await pg.$eval('.tccats svg.rti circle', c => !!c) , 'Classic is the sun (circle + rays)');
  await pg.click('.tccats [data-k=blitz]');
  ok((await pg.$$eval('.tcgrid', gs => [...gs[0].children].map(b => b.innerText.trim()))).join('|') === '3|5', 'Blitz minutes 3 and 5');
  ok(await txt('.tcsum') === '3 + 0 | Blitz', 'summary: ' + await txt('.tcsum'));
  ok(await pg.$eval('.tcsum b', b => b.getAttribute('dir') === 'ltr'), 'the line is left to right');
  const incs = await pg.$$eval('.tcgrid', gs => gs[1] ? [...gs[1].children].map(b => b.innerText.trim()) : []); ok(incs.join('|') === '0|2|3|5|10', 'increments: ' + incs.join('|'));
  await pg.click('.tcgrid [data-tc=inc][data-k="3"]'); await pg.click('.tcgrid [data-tc=base][data-k="300"]');
  ok(await txt('.tcsum') === '5 + 3 | Blitz', 'summary after picking 5 and 3: ' + await txt('.tcsum'));
  ok(await txt('.tccus') === 'تخصيص 5 + 3', 'the custom row is folded and shows 5 + 3: ' + await txt('.tccus'));
  ok(!(await pg.$('.tccusb')), 'the custom box is folded');
  await shot('time-open');
  /* custom */
  await pg.click('.tccus'); await pg.waitForSelector('.tccusb');
  ok(await pg.$eval('.tcmin', i => i.value) === '5' && await pg.$eval('.tcsec', i => i.value) === '3', 'the boxes start with 5 and 3');
  await shot('time-custom');
  await pg.fill('.tcmin', '300'); await pg.click('[data-tc=ok]'); ok((await txt('.tccerr')).length > 5 && (await tc()).base === 300, 'a wrong number shows a message and changes nothing');
  await pg.fill('.tcmin', '٧'); await pg.fill('.tcsec', '3'); await pg.click('[data-tc=ok]'); await pg.waitForTimeout(100);
  ok(await txt('.tcsum') === '7 + 3 | Blitz', 'custom 7 + 3 (Arabic digit accepted): ' + await txt('.tcsum'));
  ok(await pg.$eval('.tccats [data-k=blitz]', b => b.classList.contains('on')) && (await pg.$$('.tcgrid button.on')).length === 1, 'Blitz tile on; of the minutes none, only the increment 3');
  ok(!(await pg.$('.tccusb')), 'the custom box folds after choosing');
  await pg.click('.tccus'); await pg.fill('.tcmin', '1.5'); await pg.fill('.tcsec', '0'); await pg.press('.tcsec', 'Enter');
  ok(await txt('.tcsum') === '1.5 + 0 | Bullet', 'Enter chooses, 1.5 minutes is Bullet: ' + await txt('.tcsum'));
  await pg.click('.tcsum'); ok(!(await pg.$('.tccats')), 'a tap on the line closes the tiles');
  /* the value goes to the game */
  await pg.click('.tcsum'); await pg.click('.tccus'); await pg.fill('.tcmin', '7'); await pg.fill('.tcsec', '3'); await pg.click('[data-tc=ok]');
  await pg.click('[data-v=go]'); await pg.waitForTimeout(700);
  const g = await pg.evaluate(() => { const S = window.__hc.S(); return S && S.tc; }); ok(g && g.base === 420 && g.inc === 3 && g.cat === 'blitz', 'the game starts with 7 + 3: ' + JSON.stringify(g));
  /* no clock */
  await pg.evaluate(() => window.__hc.openNewCpu('h')); await pg.waitForSelector('#dlg[open] .tcsum');
  ok(await txt('.tcsum') === '7 + 3 | Blitz', 'the last clock is remembered: ' + await txt('.tcsum'));
  await pg.click('.tcsum'); await pg.click('.tccats [data-k=none]'); ok(await txt('.tcsum') === 'بدون وقت' && !(await pg.$('.tcgrid')), 'none: no minutes, no increment');
  await pg.click('[data-v=go]'); await pg.waitForTimeout(700); ok(await pg.evaluate(() => !window.__hc.S().tc), 'a game with no clock');
  /* the room dialogs have no "none" tile */
  await pg.evaluate(() => window.__hc.quadOpenCreate()); await pg.waitForSelector('#dlg[open] .tcsum');
  ok((await txt('.tcp2 > .lbl')) === 'الوقت (لكل لاعب)', 'quad: the label stays: ' + await txt('.tcp2 > .lbl'));
  await pg.click('.tcsum'); ok((await all('.tccats button')).join('|') === 'Bullet|Blitz|Rapid|Classic', 'no "none" tile in a room dialog');
  await shot('time-quad');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | ').slice(0, 200));
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
