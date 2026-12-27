// tournaments, first place level: the two choose (shared or armageddon), then each writes a time; the lower one has Black with it and a draw is his; organiser and preset choices
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const SHOT = process.env.SHOTS || '';
const N = { hisham: 'هشام', samy: 'سامي', mona: 'منى' };
(async () => {
  const now = Date.now();
  const tourOf = (tb, extra) => {
    const g = (r, a, b, res) => ({ r, s: 'rr', o: 1, g: '', a, b, res, room: 'QQ' + r, why: res === '1/2-1/2' ? 'draw' : 'resign', src: 'game', by: a, at: now });
    const bye = (r, a) => ({ r, s: 'rr', o: 2, g: '', a, b: '' });
    const p = {}; Object.keys(N).forEach((k, i) => { p[k] = { n: N[k], at: now + i, r: 1200, d: i }; });
    return Object.assign({ v: 1, created: now, host: 'hisham', name: 'كاس الحسم', bd: 'h', rated: true, tc: { base: 180, inc: 2 }, fmt: 'rr', days: 0, semi: false, exp: 3, state: 'run', st: now, seed: 'hisham,samy,mona', tb, p,
      m: { R1_1: g(1, 'hisham', 'samy', '1/2-1/2'), R1_2: bye(1, 'mona'), R2_1: g(2, 'samy', 'mona', '1-0'), R2_2: bye(2, 'hisham'), R3_1: g(3, 'mona', 'hisham', '0-1'), R3_2: bye(3, 'samy') } }, extra || {});
  };
  const mine = { '11111': { at: now }, '22222': { at: now - 1 }, '33333': { at: now - 2 } };
  const db = await mock.create(9181, {});
  for (const k in N) await db.put('halfchess/tourmine/' + k, mine);
  await db.put('halfchess/tour/11111', tourOf('c'));
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), errs = [];
  async function player(key) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
    await ctx.addInitScript(([k, n]) => { window.__HC_DB = 'http://localhost:9181'; localStorage.setItem('hc_hb', JSON.stringify('h')); localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: n })); }, [key, N[key]]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(key + ': ' + e.message));
    await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
    return p;
  }
  const open = async (p, code) => {
    await p.click('[data-tab=modes]'); await p.click('.mrow[data-act=tour]');
    await p.waitForSelector('.tcard[data-code="' + code + '"]'); await p.click('.tcard[data-code="' + code + '"]'); await p.waitForSelector('#duoMenu .ttabs, #duoMenu .twin');
  };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + '/' + n + '.png' }); };
  const text = p => p.textContent('#duoMenu');
  const T = c => db.get('halfchess/tour/' + c);
  const A = await player('hisham'), B = await player('samy'), C = await player('mona');
  const P = { hisham: A, samy: B, mona: C };

  for (const p of [A, B, C]) await open(p, '11111');
  await A.waitForSelector('.ttb [data-t=tbc]');
  chk(/متعادل مع سامي على المركز الأول/.test(await text(A)), 'the two are asked');
  chk(await A.$('.ttb [data-t=tbshare]') !== null && await B.$('.ttb [data-t=tbshare]') === null, 'only the organiser has the override');
  chk(/بيختاروا/.test(await text(C)) && await C.$('[data-t=tbc]') === null, 'the third player only waits');
  chk(/تعادل على المركز الأول/.test(await text(C)), 'the header says so');
  await A.waitForTimeout(1500);
  chk(T('11111').state === 'run' && !T('11111').m.ARM, 'nothing happens until they choose');
  await shot(A, 'arm-ask-host'); await shot(C, 'arm-ask-other');
  await A.click('.ttb [data-t=tbc][data-v=a]');
  await A.waitForSelector('.ttb [data-v=a][disabled]');
  await B.waitForFunction(() => /هشام عايز أرماجدون/.test(document.querySelector('#duoMenu').textContent));
  chk(T('11111').p.hisham.tbc === 'a' && !T('11111').m.ARM, 'one side is not enough');
  await shot(B, 'arm-ask-second');
  await B.click('.ttb [data-t=tbc][data-v=a]');
  for (const p of [A, B]) await p.waitForSelector('.tbid input[data-bid]', { timeout: 10000 });
  const bidv = p => p.evaluate(() => document.querySelector('.tbidv').textContent);
  chk(await bidv(A) === '2:30', 'the picker starts at 2:30 of 3:00 (' + await bidv(A) + ')');
  await A.click('[data-t=bidstep][data-v="-1"]'); await A.click('[data-t=bidstep][data-v="-1"]');
  chk(await bidv(A) === '2:00', 'two steps down: 2:00');
  for (let i = 0; i < 8; i++) await A.click('[data-t=bidstep][data-v="1"]');
  chk(await bidv(A) === '2:45', 'never up to the full time: 2:45');
  for (let i = 0; i < 3; i++) await A.click('[data-t=bidstep][data-v="-1"]');
  await B.$eval('input[data-bid]', r => { r.value = 105; r.dispatchEvent(new Event('input', { bubbles: true })); });
  chk(await bidv(B) === '1:45', 'the slider: 1:45');
  const held = await B.$eval('input[data-bid]', r => { r.dataset.same = '1'; return 1; });
  await B.waitForTimeout(2500);
  chk(await B.$eval('input[data-bid]', r => r.dataset.same === '1' && r.value === '105'), 'the slider is left alone while the countdown runs');
  await shot(A, 'arm-bid');
  await A.click('[data-t=bidgo]');
  await A.waitForSelector('[data-t=bidedit]');
  await B.waitForFunction(() => /هشام كتب وقته/.test(document.querySelector('#duoMenu').textContent), null, { timeout: 10000 });
  chk(T('11111').p.hisham.tbb === 120 && !/2:00/.test(await text(B)) && await bidv(B) === '1:45', 'the other does not see the time');
  chk(/يكتبوا|بيكتبوا أوقاتهم/.test(await text(C)) && !/2:00/.test(await text(C)), 'nor does the third player');
  chk(!T('11111').m.ARM, 'one time is not enough');
  await shot(B, 'arm-bid-second'); await shot(A, 'arm-bid-sent');
  await B.click('[data-t=bidgo]');
  await B.waitForFunction(() => /أرماجدون على المركز الأول/.test(document.querySelector('#duoMenu').textContent) && document.querySelector('[data-t=play][data-m=ARM]'), null, { timeout: 10000 });
  const m = T('11111').m.ARM;
  chk(m && m.s === 'arm' && m.r === 4 && m.b === 'samy' && m.a === 'hisham' && m.bb === 105, 'the lower time has Black: ' + JSON.stringify(m));
  const W = P[m.a], Bk = P[m.b];
  await shot(W, 'arm-card');
  await W.click('[data-t=play][data-m=ARM]');
  await W.waitForFunction(() => { const s = window.__hc.S(); return s && s.mode === 'online' && s.online.color === 1; }, null, { timeout: 10000 });
  await Bk.waitForSelector('.tready', { timeout: 10000 });
  await Bk.click('[data-t=play][data-m=ARM]');
  for (const p of [W, Bk]) await p.waitForFunction(() => { const s = window.__hc.S(); return s && s.mode === 'online' && s.online.hasOpp; }, null, { timeout: 10000 });
  const room = db.get('halfchess/rooms/' + T('11111').m.ARM.room);
  chk(room.tc.base === 180 && room.tc.bb === 105 && room.tc.inc === 2 && room.tn === '11111/ARM', 'room clock ' + JSON.stringify(room.tc));
  const clocks = p => p.evaluate(() => { const s = window.__hc.S(); return [s.clk.w, s.clk.b]; });
  chk((await clocks(W)).join() === '180000,105000' && (await clocks(Bk)).join() === '180000,105000', 'both see 3:00 against 1:45');
  const shown = await Bk.evaluate(() => [...document.querySelectorAll('#game .clk')].map(e => e.textContent).sort().join());
  chk(shown === '1:45,3:00', 'clocks on screen ' + shown);
  await shot(Bk, 'arm-game');
  for (let i = 0; i < 4; i++) {
    const p = i % 2 ? Bk : W;
    await p.waitForFunction(() => { const s = window.__hc.S(); return s.game.pos.turn === s.online.color; }, null, { timeout: 10000 });
    await p.evaluate(() => { const s = window.__hc.S(); const u = s.game.core.uci(s.game.pos.legalMoves()[0]); window.__hc.varFns.playUci(u, 'human'); });
    await p.waitForTimeout(400);
  }
  const c2 = await clocks(W);
  chk(c2[0] > 180000 && c2[0] < 185000 && c2[1] > 105000 && c2[1] < 110000, 'the clocks run from 3:00 and 1:45 with 2s a move: ' + c2.map(Math.round));
  await W.click('#game [data-q=draw], #game [data-act=draw]');
  await Bk.click('[data-act=acceptdraw]');
  for (const p of [W, Bk]) await p.waitForSelector('#dlg .egt', { timeout: 10000 });
  chk((await Bk.textContent('#dlg .egt')).trim() === 'كسبت!' && (await W.textContent('#dlg .egt')).trim() === 'خسرت', 'a draw is a win for Black');
  chk(/التعادل للأسود/.test(await W.textContent('#dlg')), 'the box says why');
  await shot(Bk, 'arm-over');
  for (const p of [W, Bk]) { await p.click('#dlg [data-eg=new]'); await p.waitForSelector('#duoMenu .twin', { timeout: 10000 }); }
  await C.waitForSelector('#duoMenu .twin', { timeout: 10000 });
  chk(T('11111').state === 'done' && T('11111').m.ARM.res === '1/2-1/2', 'finished; the game is kept as a draw');
  const win = (await C.textContent('.twin')).trim();
  chk(win === 'الفايز: ' + N[m.b], 'winner: ' + win);
  const rows = await C.$$eval('.ttable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.trim()).join('|')));
  chk(rows[0].startsWith('1|' + N[m.b] + '|') && rows[1].startsWith('2|' + N[m.a] + '|') && rows[0].endsWith('|2.5') && rows[1].endsWith('|2.5'), 'table: ' + rows.join('  '));
  await shot(C, 'arm-end');
  await A.waitForTimeout(2500);
  const rk = k => db.get('halfchess/rank/blitz/' + k);
  chk(rk('hisham') && rk('hisham').g === 2, 'the armageddon game is not rated (hisham rated games ' + (rk('hisham') && rk('hisham').g) + ')');

  // the organiser makes it shared
  await db.put('halfchess/tour/22222', tourOf('c'));
  for (const p of [A, C]) { await p.goto('http://localhost:8765/index.html'); await p.evaluate(() => { history.replaceState(null, ''); }); await p.goto('http://localhost:8765/index.html'); }
  const A2 = await player('hisham'), C2 = await player('mona');
  await open(A2, '22222'); await A2.click('.ttb [data-t=tbshare]');
  await A2.waitForSelector('.twin', { timeout: 10000 });
  chk(/مناصفة/.test(await A2.textContent('.twin')) && T('22222').state === 'done' && !T('22222').m.ARM, 'the organiser: shared');
  // preset shared / preset armageddon / nobody chooses in time
  await db.put('halfchess/tour/33333', tourOf('s'));
  await open(C2, '33333'); await C2.waitForSelector('.twin', { timeout: 10000 });
  chk(/مناصفة/.test(await C2.textContent('.twin')) && !T('33333').m.ARM, 'preset shared: ends at once');
  await db.put('halfchess/tour/33333', tourOf('a'));
  const open3 = async key => { const p = await player(key); await p.click('[data-tab=modes]'); await p.click('.mrow[data-act=tour]'); await p.click('.tcard[data-code="33333"]'); await p.waitForSelector('#duoMenu .ttabs, #duoMenu .twin'); return p; };
  const C3 = await open3('mona');
  await C3.waitForFunction(() => /بيكتبوا أوقاتهم/.test(document.querySelector('#duoMenu').textContent), null, { timeout: 10000 });
  await C3.waitForTimeout(800);
  chk(!T('33333').m.ARM && T('33333').state === 'run', 'preset armageddon: straight to writing the times');
  const late = (tb, ms, p) => { const t = tourOf(tb); for (const id in t.m) if (t.m[id].at) t.m[id].at = now - ms; if (p) for (const k in p) t.p[k].tbb = p[k]; return t; };
  await db.put('halfchess/tour/33333', late('a', 11 * 60000, { samy: 90 }));
  await C3.waitForFunction(() => /أرماجدون/.test(document.querySelector('#duoMenu').textContent), null, { timeout: 12000 });
  await C3.waitForTimeout(7000);
  const one = T('33333').m.ARM;
  chk(one && one.b === 'samy' && one.bb === 90 && one.a === 'hisham', 'only one wrote in time: he has Black with it ' + JSON.stringify(one || null));
  await db.put('halfchess/tour/33333', late('a', 11 * 60000));
  await C3.waitForSelector('.twin', { timeout: 12000 });
  chk(/مناصفة/.test(await C3.textContent('.twin')) && T('33333').state === 'done', 'nobody wrote in time: shared');
  await db.put('halfchess/tour/33333', late('c', 6 * 60000));
  const C4 = await open3('mona'); await C4.waitForSelector('.twin', { timeout: 12000 });
  chk(/مناصفة/.test(await C4.textContent('.twin')), 'nobody chose in 5 minutes: shared');

  // a new tournament: the choice in the wizard and in the waiting room
  const A3 = await player('hisham'); await A3.click('[data-tab=modes]'); await A3.click('.mrow[data-act=tour]');
  await A3.click('#duoMenu [data-t=new]'); await A3.click('#duoMenu [data-t=next]'); await A3.click('#duoMenu [data-t=next]');
  chk(await A3.getAttribute('[data-k=tb].on', 'data-v') === 'c', 'the wizard starts on: the two choose');
  await A3.click('[data-t=set][data-k=tb][data-v=a]'); await shot(A3, 'arm-wizard');
  await A3.click('#duoMenu [data-t=next]');
  chk(/تعادل الأول/.test(await text(A3)), 'in the summary'); await shot(A3, 'arm-summary');
  await A3.click('[data-t=create]'); await A3.waitForSelector('#duoMenu .dcode');
  const code = (await A3.textContent('#duoMenu .dcode')).trim();
  chk(T(code).tb === 'a', 'saved');
  await A3.click('[data-t=tbset][data-v=s]');
  await A3.waitForFunction(() => document.querySelector('[data-t=tbset].on').getAttribute('data-v') === 's');
  chk(T(code).tb === 's', 'changed in the waiting room');
  await shot(A3, 'arm-wait');

  chk(!errs.length, 'no page errors ' + errs.join(' ; '));
  await br.close(); await db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR ' + e.message); process.exit(1); });
