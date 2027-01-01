/* 12 Dec "basics" pictures: the home screen, the board chip and its dialog, Play -> «ابدأ لعبة», computer level, new room, daily puzzle, tools */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const pzlib = require('./mock-pz.js')(9145);
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(9133, {
    halfchess: {
      duo: {}, rooms: {}, friends: { ahmed: { sara: { n: 'Sara', ts: 1 }, omar: { n: 'Omar', ts: 2 } } },
      presence: { sara: { t: Date.now() } }
    }
  });
  const br = await chromium.launch();
  const make = async (w, h, extra) => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript((ex) => {
      window.__HC_PZ = 'http://localhost:9145/pz/v1/'; window.__HC_DB = 'http://localhost:9133';
      try {
        if (sessionStorage.getItem('x')) return; sessionStorage.setItem('x', '1');
        localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' }));
        Object.keys(ex).forEach((k) => localStorage.setItem(k, JSON.stringify(ex[k])));
      } catch (e) { }
    }, extra || {});
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForTimeout(1500);
    return pg;
  };
  const wait = (pg, ms) => pg.waitForTimeout(ms || 400);
  const text = (pg, q) => pg.evaluate((q) => (document.querySelector(q) || {}).textContent || '', q);
  const goHome = async (pg) => {
    await pg.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); });
    await pg.click('#hdrBack'); await wait(pg, 500);
    const b = await pg.$('#dlg[open] [data-v=go]'); if (b) { await b.click(); await wait(pg, 600); }
  };

  /* ---------- signed out, phone ---------- */
  let pg = await make(360, 800);
  const home = await text(pg, '#home');
  ok(/لغز اليوم/.test(home) && /سلسلة يوم/.test(home), 'daily puzzle card with the app streak of day one');
  ok(await pg.$$eval('#home .rtiles.home3 .rtile', els => els.map(e => e.getAttribute('data-cat') || e.getAttribute('data-act')).join()) === 'bullet,blitz,rapid,classic,rank', 'four rating tiles (Bullet, Blitz, Rapid, Classic) then the leaderboard box, last');
  ok(await pg.$eval('#home .rtiles.home3', el => { const b = el.getBoundingClientRect(), seen = [...el.children].filter(c => { const r = c.getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1; }); return seen.map(c => c.dataset.cat || c.dataset.act).join() === 'bullet,blitz,rapid' && el.scrollWidth > el.clientWidth + 50 && document.documentElement.scrollWidth <= window.innerWidth; }), 'three are on screen, the rest are reached by swiping, the page itself does not scroll sideways');
  ok(/سجّل دخول تشوف أصحابك المتصلين وتتحداهم/.test(home) && /دخول/.test(home), 'friends line asks to sign in');
  ok(/لسه مفيش مباريات أونلاين/.test(home), 'recent games: none yet');
  ok(!!(await pg.$('#home [data-act=anamenu]')) && !(await pg.$('#home [data-act=resumes]')), 'tools: analysis card, no resume card without saved games');
  ok(!(await pg.$('#home .bsel')) && !(await pg.$('#home [data-act=cpu]')), 'the old board chooser and mode cards are gone');
  const pos = await pg.evaluate(() => { const p = document.querySelector('.playbar').getBoundingClientRect(), n = document.querySelector('#bnav').getBoundingClientRect(); return [Math.round(p.bottom), Math.round(n.top), document.documentElement.scrollWidth]; });
  ok(pos[0] <= pos[1] + 1 && pos[2] <= 360, 'Play bar sits above the bottom bar, no sideways scroll (' + pos.join('/') + ')');
  await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(pg, 300);
  ok(await pg.evaluate(() => { const last = document.querySelector('#home .htools').getBoundingClientRect(), p = document.querySelector('.playbar').getBoundingClientRect(); return last.bottom <= p.top + 1; }), 'scrolled to the end, nothing hides under the Play bar');
  ok(await pg.evaluate(() => document.documentElement.hasAttribute('data-g12')), 'the home screen uses the new green');

  /* board chip: a tap switches the board, a long press opens the sheet */
  const hold = async () => { const r = await pg.$eval('#hsize', e => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }); await pg.mouse.move(r[0], r[1]); await pg.mouse.down(); await wait(pg, 750); await pg.mouse.up(); await wait(pg, 400); };
  ok(await pg.$eval('#hsize', e => getComputedStyle(e).display !== 'none' && !e.disabled && /4×8/.test(e.textContent)), 'board chip is shown on home and can be tapped');
  await pg.click('#hsize'); await wait(pg);
  ok(/8×8/.test(await text(pg, '#hsize')) && !(await pg.$('#dlg[open]')), 'one tap switches to 8×8 without any sheet');
  await pg.click('#hsize'); await wait(pg);
  ok(/4×8/.test(await text(pg, '#hsize')), 'a second tap goes back to 4×8');
  await hold();
  ok(await pg.$eval('#dlg', d => d.open) && /4×8/.test(await text(pg, '#hsize')), 'a long press opens the sheet, stays open after release, and does not switch');
  ok(/الرقعة الكاملة بكل قطعها/.test(await text(pg, '#dlg')) && /نص رقعة: 4 أعمدة × 8 صفوف/.test(await text(pg, '#dlg')), 'board dialog: the two boards');
  await pg.click('.bdrow[data-bv=f] .bdmore'); await wait(pg, 200);
  ok(await pg.$eval('.bdrow[data-bv=f] .bdrules', e => !e.hidden && /كش مات/.test(e.textContent)), '«شرح طريقة اللعب» opens the rules of that board');
  ok(await pg.$eval('.bdrow[data-bv=h]', e => e.classList.contains('on')), 'reading the rules does not change the choice');
  await pg.click('.bdrow[data-bv=f] .hbpick'); await pg.click('#dlg .dlgx'); await wait(pg);
  ok(/4×8/.test(await text(pg, '#hsize')), 'closing with X keeps the old board');
  await pg.click('#hsize'); await wait(pg, 700);
  ok(/8×8/.test(await text(pg, '#hsize')), 'the tap after a long press switches normally');
  for (const t of ['modes', 'learn', 'more']) { await pg.click('#bnav [data-tab=' + t + ']'); await wait(pg); ok(await pg.$eval('#hsize', e => getComputedStyle(e).display === 'none'), 'no board chip on the ' + t + ' tab'); }
  ok(!(await pg.$('#home [data-act=rules]')), 'no rules row under «المزيد»');
  await pg.click('#bnav [data-tab=learn]'); await wait(pg);
  ok(!(await pg.$('#home [data-act=rules]')), 'no rules row under «تعلم»');
  await pg.click('#bnav [data-tab=pz]'); await wait(pg);
  ok(await pg.$eval('#hsize', e => getComputedStyle(e).display !== 'none') && !(await pg.$('.pzbseg')), 'puzzles: the header chip, and no second selector');
  await pg.click('#bnav [data-tab=play]'); await wait(pg);

  /* Play -> start a game against the computer */
  await pg.click('[data-act=start]'); await wait(pg);
  ok(/ابدأ لعبة/.test(await text(pg, '#dlg')) && await pg.$eval('.smode[data-m=cpu]', e => e.classList.contains('on')), '«ابدأ لعبة» opens on the computer mode');
  await pg.click('.smode[data-m=cpu]'); await wait(pg);
  ok(/مستوى الكمبيوتر/.test(await text(pg, '#dlg')) && (await pg.$$('.lvt')).length === 6, 'tapping the chosen computer row opens the six levels');
  await pg.click('.lvt[data-l="4"]'); await pg.click('#dlg [data-v=ok]'); await wait(pg, 600);
  ok(/ابدأ لعبة/.test(await text(pg, '#dlg')) && /مستوى 4/.test(await text(pg, '.smode[data-m=cpu]')), 'back in «ابدأ لعبة» with level 4');
  await pg.click('#sgColor button[data-k=b]'); await pg.click('#dlg [data-v=go]'); await wait(pg, 900);
  let st = await pg.evaluate(() => { const S = window.__hc.S(); return S ? { mode: S.mode, level: S.level, color: S.humanColor, v: S.v } : null; });
  ok(st && st.mode === 'cpu' && st.level === 4 && st.color === -1 && st.v === 'f', 'game starts: computer, level 4, black, 8×8 ' + JSON.stringify(st));
  await goHome(pg);
  await pg.click('[data-act=start]'); await wait(pg);
  ok(/مستوى 4/.test(await text(pg, '.smode[data-m=cpu]')) && await pg.$eval('#sgColor button[data-k=b]', e => e.classList.contains('on')), 'the choices are remembered');
  await pg.click('.smode[data-m=local]'); await wait(pg, 200);
  ok(await pg.$eval('#dlg .scol', e => e.hidden), 'no colour choice on the same device');
  await pg.click('#dlg [data-v=go]'); await wait(pg, 900);
  ok(await pg.evaluate(() => window.__hc.S().mode) === 'local', 'same device game starts');
  await goHome(pg);

  /* online -> new room */
  await pg.click('[data-act=start]'); await wait(pg); await pg.click('.smode[data-m=online]'); await pg.click('#dlg [data-v=go]'); await wait(pg);
  ok(/غرفة جديدة/.test(await text(pg, '#dlg')) && (await pg.$$('.rcol')).length === 3, 'online: «غرفة جديدة» with three colour cards');
  const cw = await pg.$$eval('.rcol', els => els.map(e => Math.round(e.getBoundingClientRect().width)));
  ok(cw.every(w => w >= 85), 'the colour cards share the width ' + cw.join(','));
  ok(!(await pg.$('#olFind')), 'no «challenge by name» when signed out');
  await pg.fill('#olCode', '23456'); await wait(pg, 200);
  ok((await text(pg, '#dlg [data-v=find]')) === 'ادخل الغرفة', 'typing a code turns the button into «ادخل الغرفة»');
  await pg.click('#dlg [data-v=find]'); await wait(pg, 700);
  ok(/مش موجودة|مش لاقي|غلط/.test(await text(pg, '#olErr')), 'a wrong code says so: ' + await text(pg, '#olErr'));
  await pg.fill('#olCode', ''); await wait(pg, 200);
  ok((await text(pg, '#dlg [data-v=find]')) === 'ابحث عن لاعب', 'empty code: «ابحث عن لاعب»');
  await pg.click('.rcol[data-c=w]'); await pg.fill('#olName', 'Tester'); await pg.click('#olCreate'); await wait(pg, 1500);
  st = await pg.evaluate(() => { const S = window.__hc.S(); return S && S.online ? { mode: S.mode, color: S.online.color, code: S.online.code } : null; });
  ok(st && st.mode === 'online' && st.color === 1 && /^\d{4,6}$/.test(st.code), 'creating a room works ' + JSON.stringify(st));
  await goHome(pg);
  ok(/تابع من حيث توقفت/.test(await text(pg, '#contBox')) && /ماتش أونلاين/.test(await text(pg, '#contBox')), 'the open room shows in the continue box');

  /* daily puzzle: from the library, 8x8, the same one all day */
  await pg.click('#home [data-act=daily]'); await wait(pg, 1500);
  const pz = await pg.evaluate(() => { const S = window.__hc.S(); return { mode: S.mode, s: S.pz.p.s, v: S.v, id: S.pz.rec.i, daily: S.pz.daily }; });
  ok(pz.mode === 'puzzle' && pz.v === 'f' && pz.daily, '«حلّ» opens today’s puzzle from the library');
  for (let i = 1; i < pz.s.length; i += 2) { await pg.evaluate((u) => window.__hc.varFns.playUci(u, 'human'), pz.s[i]); await wait(pg, 1100); }
  ok(/حليتها/.test(await text(pg, '#gamewrap')), 'puzzle solved');
  await goHome(pg);
  ok(/✓[\s\S]*سلسلة يوم/.test(await text(pg, '#home .hcard.daily')), 'solved today is ticked, the app streak stays: ' + await text(pg, '#home .hcard.daily'));
  await pg.click('#home [data-act=daily]'); await wait(pg, 1200);
  ok(await pg.evaluate((id) => window.__hc.S().pz.rec.i === id, pz.id), 'the same puzzle all day');
  await goHome(pg);
  await pg.click('#home .hcard.daily .ht'); await wait(pg);
  ok(!!(await pg.$('#home #pzdb')), 'tapping the card opens the puzzles tab');
  await pg.click('#bnav [data-tab=play]'); await wait(pg);

  /* tools */
  await pg.click('#home [data-act=anamenu]'); await wait(pg);
  ok(await pg.$$eval('#dlg .lrow', els => els.map(e => e.getAttribute('data-act')).join()) === 'analysis,pgn,imgana', 'analysis card: board, PGN, picture');
  await pg.click('#dlg .lrow[data-act=pgn]'); await wait(pg);
  ok(/PGN/.test(await text(pg, '#dlg')) && !!(await pg.$('#dlg textarea')), 'PGN opens the paste box');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));

  /* ---------- saved games, including an analysis ---------- */
  pg = await make(360, 800, {
    hc_resumes: [{ rid: 'a1', mode: 'cpu', level: 3, v: 'f', moves: ['e2e4', 'e7e5'], humanColor: 1, ts: 2 }, { rid: 'a2', mode: 'analysis', moves: ['e2e3'], ts: 1 }],
    hc_history: [{ id: 'h1', mode: 'online', result: '1-0', me: 1, ts: Date.now(), moves: ['e2e3'], names: { w: 'أنا', b: 'Sara' } }]
  });
  ok(/تابع من حيث توقفت/.test(await text(pg, '#contBox')) && /ضد الكمبيوتر \| متوسط/.test(await text(pg, '#contBox')), 'the continue box shows the newest saved game');
  ok((await pg.$$('#homeGm .hrow')).length === 1 && !(await pg.$('#homeGm [data-g=del]')), 'the last online game shows, without a delete button');
  await pg.click('#home [data-act=resumes]'); await wait(pg);
  let rows = await pg.$$eval('#dlg .hrow.rsm', els => els.map(e => e.querySelector('.ht b').textContent + ' / ' + e.querySelector('.ht span').textContent.replace(/[\u2066\u2069]/g, '')));
  ok(rows.length === 2 && rows[0] === 'ضد الكمبيوتر | متوسط / 8×8 | 2 نقلة' && rows[1] === 'لوحة التحليل / 4×8 | 1 نقلة', 'resume dialog rows ' + JSON.stringify(rows));
  ok(await pg.$eval('#dlg .hrow.rsm', e => { const r = e.getBoundingClientRect(), d = e.closest('.dbody').getBoundingClientRect(); return r.left >= d.left - 1 && r.right <= d.right + 1; }), 'rows stay inside the dialog');
  await pg.click('#dlg .hrow.rsm:nth-child(2) [data-act=resume]'); await wait(pg, 900);
  st = await pg.evaluate(() => { const S = window.__hc.S(); return { mode: S.mode, n: S.game.moves.length }; });
  ok(st.mode === 'analysis' && st.n === 1, 'an analysis session continues ' + JSON.stringify(st));
  await goHome(pg);
  await pg.click('#home [data-act=resumes]'); await wait(pg);
  ok((await pg.$$('#dlg .hrow.rsm')).length === 2, 'it is back in the list after leaving');
  await pg.click('#dlg .hrow.rsm [data-act=resume-del]'); await wait(pg);
  await pg.click('#dlg [data-v=ok], #dlg [data-v=go], #dlg [data-v=yes], #dlg .btn.danger'); await wait(pg, 600);
  ok((await pg.$$('#dlg[open] .hrow.rsm')).length === 1, 'delete removes one and shows the rest');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));

  /* ---------- signed in ---------- */
  pg = await make(360, 800, { hc_acct: { key: 'ahmed', name: 'Ahmed' } });
  await wait(pg, 1500);
  const fr = await text(pg, '#homeFr');
  const cards = await pg.$$eval('#homeFr .fcard', els => els.map(e => e.dataset.name + ':' + e.querySelector('.stl').textContent + ':' + e.querySelector('.btn').textContent));
  ok(cards.length >= 2 && /^Sara:متصل/.test(cards[0]) && cards.some(c => /^Omar:مش متصل:تحدّ$/.test(c)) && /تحدّ/.test(fr), 'a card for every friend, online first, each with a challenge button: ' + JSON.stringify(cards));
  await pg.screenshot({ path: '/home/claude/work/shots15/home-friends.png' });
  await pg.click('[data-act=start]'); await wait(pg); await pg.click('.smode[data-m=online]'); await pg.click('#dlg [data-v=go]'); await wait(pg);
  ok(!(await pg.$('#olName')) && !!(await pg.$('#olFind')), 'signed in: no name box, «تحدّى صاحبك بالاسم» is there');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));

  /* ---------- wide screens ---------- */
  for (const [w, h] of [[800, 900], [1280, 800]]) {
    pg = await make(w, h);
    const g = await pg.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect(), p = r('.playbar .btn'), c = r('.hcard.daily'), s = r('#home .sect'), n = r('#bnav');
      return { p: Math.round(p.left + p.width / 2), c: Math.round(c.left + c.width / 2), s: Math.round(s.left + s.width / 2), over: p.bottom <= n.top + 1 || p.right <= n.left + 1, sw: document.documentElement.scrollWidth };
    });
    ok(Math.abs(g.p - g.c) <= 2 && Math.abs(g.s - g.c) <= 2 && g.over && g.sw <= w, w + ': one centred column, Play button clear of the navigation ' + JSON.stringify(g));
    ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));
  }

  await br.close(); db.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message); process.exit(2); });
