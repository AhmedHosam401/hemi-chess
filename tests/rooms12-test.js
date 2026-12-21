/* 20 Dec: the room screens (duo, alliance, quad): numeric code, folded summary, cards with (rating), empty places, level sheet */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9172), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const now = Date.now();
  const pl = (k, n, r, t) => ({ id: 'u:' + k, name: n, k, r, t });
  const duoP = { 0: pl('alice', 'Alice', 1200, 1), 1: pl('omar', 'Omar', 1180, 1), 2: pl('sara', 'Sara', 1310, 2) };
  const db = await mock.create(MP, { halfchess: {
    duo: { 95673: { v: 1, bd: 'f', created: now, n: 4, k: 1, tm: 'r', hb: 1, tc: { base: 300, inc: 5 }, mv: '', p: { 0: pl('alice', 'Alice', 1200, 1), 1: pl('omar', 'Omar', 1180, 1) } }, 51237: { v: 1, bd: 'f', created: now, n: 4, k: 1, tm: 'r', tc: { base: 300, inc: 5 }, mv: '', p: duoP }, 62348: { v: 1, bd: 'f', created: now, n: 4, k: 1, tm: 'p', tc: { base: 300, inc: 5 }, mv: '', p: { 0: pl('alice', 'Alice', 1200, 1), 1: pl('omar', 'Omar', 1180, 2), 2: pl('sara', 'Sara', 1310, 0) } } },
    quad: { 84562: { v: 1, bd: 'x', created: now, tc: { base: 300, inc: 5 }, mv: '', p: { 0: pl('alice', 'Alice', 1200), 1: pl('omar', 'Omar', 1180) } }, 73459: { v: 1, bd: 't', created: now, tc: { base: 300, inc: 5 }, mv: '', p: { 0: pl('alice', 'Alice', 1200), 1: pl('omar', 'Omar', 1180), 2: pl('sara', 'Sara', 1310) } } },
    users: { alice: { name: 'Alice', created: now } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() })); }, [MP, THEME]);
  const errs = []; const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
  const open = async hash => { await pg.goto('http://localhost:8765/index.html#' + hash); await pg.reload(); await pg.waitForSelector('#duoRoom .rmcode', { timeout: 15000 }); await pg.waitForTimeout(500); };
  const txt = sel => pg.$$eval(sel, es => es.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  const shot = n => pg.screenshot({ path: '/home/claude/work/shots12/' + n + '-' + THEME + '.png' });

  /* ---- duo, random teams ---- */
  await open('d=51237');
  ok((await txt('#duoRoom .rmcode'))[0] === '51237', 'the code is digits only');
  ok(await pg.$eval('.rmsum .dchips', e => getComputedStyle(e).display === 'none'), 'the summary is folded');
  ok(/4 لاعبين \(2 ضد 2\) \| .* \| 5 \+ 5/.test((await txt('.rmsum > button'))[0]), 'one summary line: ' + (await txt('.rmsum > button'))[0]);
  await pg.click('.rmsum > button'); ok(await pg.$eval('.rmsum .dchips', e => getComputedStyle(e).display !== 'none'), 'tapping the summary opens the chips');
  await pg.click('.rmsum > button');
  const seats = await txt('#duoRoom .rmseat'); ok(seats.length === 3 && /Alice الهوست \| أنت \| \(1200\)/.test(seats[0]) && /Omar \(1180\)/.test(seats[1]) && /Sara \(1310\)/.test(seats[2]), 'three cards with the rating in brackets: ' + seats.join(' / '));
  ok((await pg.$$('#duoRoom .rmempty')).length === 1 && (await txt('#duoRoom .rmempty'))[0].includes('فاضي') && (await txt('#duoRoom .rmempty'))[0].includes('كمّل بالكمبيوتر'), 'one empty place with the computer button');
  ok(!(await pg.$('#duoRoom .rmempty [data-d=team]')), 'no "move me here" when teams are drawn at random');
  const st = await pg.$eval('#duoRoom .rmstart .btn', b => ({ dis: b.disabled, t: b.innerText.trim() })); ok(st.dis && st.t === 'ابدأ اللعب', 'start is disabled');
  ok((await txt('#duoRoom .rmstart .note'))[0] === 'لسه محتاجين 1 لاعب', 'the note says who is missing');
  ok(!(await pg.$('.top .hsize:not([style*="display: none"])')) || await pg.$eval('.top .hsize', e => getComputedStyle(e).display === 'none'), 'no board chip in the room header');
  await shot('rooms-duo');
  /* the computer in the empty place */
  await pg.click('#duoRoom [data-d=botseat]'); await pg.waitForSelector('.lvs .lvgrid button', { timeout: 5000 }); await pg.waitForTimeout(400);
  const tiles = await txt('.lvs .lvgrid button'); ok(tiles.length === 6 && /مبتدئ 500 Elo/.test(tiles[0]) && /ماستر 3000 Elo/.test(tiles[5]), 'six levels with the rating: ' + tiles.join(' | '));
  ok(/للمكان الفاضي ده بس/.test((await txt('.lvs .lvd'))[0]), 'one place: its own text');
  await shot('rooms-level');
  await pg.click('.lvs .lvgrid button[data-k="4"]'); await pg.click('.lvs .lvgo'); await pg.waitForTimeout(900);
  ok(!(await pg.$('#dlg[open]')), 'the sheet closes');
  const seat3 = db.get ? await db.get('halfchess/duo/51237/p/3') : null; ok(seat3 && seat3.id === 'bot:4', 'a computer of level 4 sits in the place: ' + JSON.stringify(seat3));
  await pg.waitForTimeout(500);
  const bot = (await txt('#duoRoom .rmseat.bot'))[0]; ok(/Computer \(1500\)/.test(bot), 'the card shows Computer (1500): ' + bot);
  /* change its level */
  await pg.click('#duoRoom .rmlv'); await pg.waitForSelector('.lvs .lvgrid button.on'); await pg.waitForTimeout(300);
  ok(/صعب/.test((await txt('.lvs .lvgrid button.on'))[0]), 'the current level is selected'); ok((await txt('.lvs .lvgo'))[0] === 'تمام', 'button: تمام');
  await pg.click('.lvs .lvgrid button[data-k="1"]'); await pg.click('.lvs .lvgo'); await pg.waitForTimeout(1200);
  const seat3b = await db.get('halfchess/duo/51237/p/3'); ok(seat3b && seat3b.id === 'bot:1', 'the level was changed: ' + JSON.stringify(seat3b));
  ok(!(await pg.$('#duoRoom [data-d=botfill]')) && (await pg.$eval('#duoRoom .rmstart .btn', b => !b.disabled)), 'full room: no fill button, start is on');
  await pg.evaluate(() => { const b = document.querySelector('#duoRoom [data-d=kick][data-seat="3"]'); b && b.click(); }); await pg.waitForTimeout(800);
  /* the host fills all the empty places with one level */
  await pg.evaluate(() => { const b = document.querySelector('#duoRoom [data-d=kick][data-seat="2"]'); b && b.click(); }); await pg.waitForTimeout(800);
  await pg.click('#duoRoom [data-d=botfill]'); await pg.waitForSelector('.lvs .lvgrid button'); await pg.waitForTimeout(300);
  ok(/نفس المستوى لكل الأماكن الفاضية/.test((await txt('.lvs .lvd'))[0]) && (await txt('.lvs .lvgo'))[0] === 'ضيف', 'all places: its own text and button');
  await pg.click('.lvs [data-lv=x]'); await pg.waitForTimeout(400); ok(!(await pg.$('#dlg[open]')), 'the X closes the sheet');

  /* ---- duo, players pick teams ---- */
  await open('d=62348');
  const grp = await txt('#duoRoom .rmgrp'); ok(grp.length === 3 && /لسه بيختاروا/.test(grp[0]) && /فريق 1 1\/2/.test(grp[1]) && /فريق 2 1\/2/.test(grp[2]), 'groups: ' + grp.join(' / '));
  ok((await pg.$$('#duoRoom .rmempty [data-d=team]')).length === 1, 'one "move me here" for the team I am not in');
  await shot('rooms-duo-pick');

  /* ---- alliance ---- */
  await open('q=73459');
  const g2 = await txt('#duoRoom .rmgrp'); ok(g2.length === 2 && /فريق 1 2\/2/.test(g2[0]) && /فريق 2 1\/2/.test(g2[1]), 'alliance groups: ' + g2.join(' / '));
  ok((await pg.$$('#duoRoom .rmseat')).length === 3 && (await pg.$$('#duoRoom .rmempty')).length === 1, 'three cards and one empty place');
  ok((await txt('#duoRoom .rmcode'))[0] === '73459', 'numeric code');
  await shot('rooms-alliance');
  /* ---- Hand & Brain: fixed places in two groups ---- */
  await open('d=95673');
  const g3 = await txt('#duoRoom .rmgrp'); ok(g3.length === 2 && /فريق 1 2\/2/.test(g3[0]) && /فريق 2 0\/2/.test(g3[1]), 'hand and brain groups: ' + g3.join(' / '));
  ok((await pg.$$('#duoRoom .rmempty')).length === 2, 'two empty places in team 2');
  await shot('rooms-hb');
  /* ---- quad, everyone for himself ---- */
  await open('q=84562');
  ok((await pg.$$('#duoRoom .rmgrp')).length === 0 && (await pg.$$('#duoRoom .rmseat')).length === 2 && (await pg.$$('#duoRoom .rmempty')).length === 2, 'quad: one flat list, 2 cards, 2 empty places');
  ok(/4 لاعبين \(1 ضد 1 ضد 1 ضد 1\)/.test((await txt('.rmsum > button'))[0]), 'quad summary: ' + (await txt('.rmsum > button'))[0]);
  await shot('rooms-quad');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | ').slice(0, 200));
  await br.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
