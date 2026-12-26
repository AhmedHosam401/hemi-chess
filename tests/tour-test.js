// tournaments: three accounts create, join by code, play a whole round robin (live games + an organiser decision), winner screen and ratings; a days league with a confirmed result
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const SHOT = process.env.SHOTS || '';
(async () => {
  const db = await mock.create(9180, {});
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), errs = [];
  async function player(key, name, hbv) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
    await ctx.addInitScript(([k, n, b]) => { window.__HC_DB = 'http://localhost:9180'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', JSON.stringify(b)); if (!localStorage.getItem('hc_acct')) localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: n })); }, [key, name, hbv]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    p.key = key;
    await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
    return p;
  }
  const A = await player('hisham', 'هشام', 'h'), B = await player('samy', 'سامي', 'f'), C = await player('mona', 'منى', 'h');
  const P = { hisham: A, samy: B, mona: C };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + '/' + n + '.png' }); };
  const text = p => p.textContent('#duoMenu');
  const openTours = async p => { await p.click('[data-tab=modes]'); await p.click('.mrow[data-act=tour]'); await p.waitForSelector('#duoMenu [data-t=new]'); };

  await openTours(A);
  await A.waitForFunction(() => /مفيش بطولات/.test(document.querySelector('#duoMenu').textContent));
  chk(true, 'empty list line'); await shot(A, 't-empty');
  await A.click('#duoMenu [data-t=new]');
  chk(/1 \/ 4/.test(await text(A)), 'step 1 of 4'); await shot(A, 't-step1');
  await A.click('#duoMenu [data-t=next]');
  await A.click('[data-t=set][data-k=n][data-v="3"]');
  chk(/المقترح/.test(await text(A)) && /دوري كامل/.test(await A.textContent('.tsug')), 'round robin suggested for 3'); await shot(A, 't-step2');
  await A.click('[data-t=more]');
  chk(await A.isDisabled('.topt[data-v=groups]'), 'two groups needs 7 players');
  await A.click('[data-t=more]');
  await A.click('#duoMenu [data-t=next]');
  chk(/3 جولات/.test(await text(A)), '3 players: 3 rounds'); await shot(A, 't-step3');
  await A.click('#duoMenu [data-t=next]');
  await A.fill('#tourName', 'كاس الصحاب');
  await shot(A, 't-step4');
  await A.click('[data-t=create]');
  await A.waitForSelector('#duoMenu .dcode');
  const code = (await A.textContent('#duoMenu .dcode')).trim();
  chk(/^\d{5}$/.test(code), 'tournament code ' + code);
  const T = () => db.get('halfchess/tour/' + code);
  chk(T().state === 'wait' && T().fmt === 'rr' && T().bd === 'h' && T().tc.base === 180 && T().rated === true && T().name === 'كاس الصحاب', 'saved settings');
  chk(await A.isDisabled('[data-t=start]'), 'cannot start alone');
  for (const p of [B, C]) {
    await openTours(p); await p.click('#duoMenu [data-t=join]'); await p.fill('#tourCode', code); await p.click('#dlg [data-v=go]');
    await p.waitForSelector('#duoMenu .dcode');
  }
  await A.waitForSelector('[data-t=start]:not([disabled])');
  chk(/سامي/.test(await text(A)) && /منى/.test(await text(A)), 'the organiser sees both');
  await shot(A, 't-wait-host'); await shot(B, 't-wait-guest');
  await A.click('[data-t=start]');
  await B.waitForSelector('.tcountdown'); chk(true, 'countdown shows to guests'); await shot(A, 't-countdown');
  await A.click('[data-t=startnow]');
  for (const p of [A, B, C]) await p.waitForSelector('#duoMenu .ttabs', { timeout: 10000 });
  chk(T().state === 'run' && Object.keys(T().m).length === 6 && T().seed.split(',').length === 3, 'schedule: 3 games and 3 byes');
  await shot(A, 't-run-a'); await shot(B, 't-run-b');

  // round 1: a live game, ended by resignation
  const games = () => Object.entries(T().m).map(([id, m]) => Object.assign({ id }, m)).filter(m => m.b).sort((x, y) => x.r - y.r);
  const winners = [];
  async function liveGame(m, resigner) {
    const W = P[m.a], Bk = P[m.b];
    await W.waitForSelector('[data-t=play][data-m="' + m.id + '"]', { timeout: 10000 });
    await W.click('[data-t=play][data-m="' + m.id + '"]');
    await W.waitForFunction(() => { const s = window.__hc.S(); return s && s.mode === 'online' && s.online.color; }, null, { timeout: 10000 });
    await Bk.waitForSelector('.tready', { timeout: 10000 });
    await Bk.click('[data-t=play][data-m="' + m.id + '"]');
    await Bk.waitForFunction(() => { const s = window.__hc.S(); return s && s.mode === 'online' && s.online.hasOpp; }, null, { timeout: 10000 });
    await W.waitForFunction(() => window.__hc.S().online.hasOpp, null, { timeout: 10000 });
    const room = db.get('halfchess/rooms/' + T().m[m.id].room);
    chk(room.tn === code + '/' + m.id && room.w.id === 'u:' + m.a && room.b.id === 'u:' + m.b, 'game ' + m.id + ': room of the tournament, colours as scheduled');
    if (!winners.length) {                        /* leaving the board goes back to the tournament, and the match can be entered again */
      await W.evaluate(() => history.back()); await W.waitForTimeout(800);
      if (await W.evaluate(() => document.querySelector('#dlg').open)) await W.click('#dlg [data-v=go]');   /* asked only once moves were made */
      await W.waitForSelector('#duoMenu .tready', { timeout: 10000 });
      chk(true, 'leaving a tournament game returns to the tournament');
      await W.click('[data-t=play][data-m="' + m.id + '"]');
      await W.waitForFunction(() => { const s = window.__hc.S(); return s && s.mode === 'online' && s.online.color === 1 && s.online.hasOpp; }, null, { timeout: 10000 });
    }
    // two moves each way so the game counts for the rating
    for (let i = 0; i < 4; i++) {
      const p = i % 2 ? Bk : W;
      await p.waitForFunction(() => { const s = window.__hc.S(); return s.game.pos.turn === s.online.color; }, null, { timeout: 10000 });
      await p.evaluate(() => { const s = window.__hc.S(); const u = s.game.core.uci(s.game.pos.legalMoves()[0]); window.__hc.varFns.playUci(u, 'human'); });
      await p.waitForTimeout(400);
    }
    const loser = resigner === 'a' ? W : Bk;
    await loser.click('#game [data-q=resign], #game [data-act=resign]');
    await loser.click('#dlg [data-v=go]');
    for (const p of [W, Bk]) await p.waitForSelector('#dlg .egbox, #dlg [data-eg=new]', { timeout: 10000 });
    chk(/رجوع للبطولة/.test(await W.textContent('#dlg')), 'end box leads back to the tournament');
    winners.push(resigner === 'a' ? m.b : m.a);
    for (const p of [W, Bk]) { await p.click('#dlg [data-eg=new]'); await p.waitForSelector('#duoMenu .ttabs', { timeout: 10000 }); }
  }
  let g = games();
  await liveGame(g[0], 'b');
  chk(T().m[g[0].id].res === '1-0' && T().m[g[0].id].src === 'game', 'round 1 result recorded');
  chk(!db.get('halfchess/rank/blitz/' + g[0].a) || db.get('halfchess/rank/blitz/' + g[0].a).g === 0, 'no rating change during the tournament');
  await A.click('[data-t=tab][data-k=rank]'); await shot(A, 't-rank');
  await A.click('[data-t=tab][data-k=sched]'); await shot(A, 't-sched');
  await A.click('[data-t=tab][data-k=rules]'); await shot(A, 't-rules');
  await A.click('[data-t=tab][data-k=mine]'); await shot(A, 't-mine');

  g = games();
  await liveGame(g[1], 'a');
  // round 3: nobody shows up, the organiser decides
  g = games();
  await A.click('[data-t=tab][data-k=sched]');
  await A.waitForSelector('[data-t=decide][data-m="' + g[2].id + '"]');
  await A.click('[data-t=decide][data-m="' + g[2].id + '"]'); await shot(A, 't-decide');
  await A.click('#dlg [data-v="0-0"]');
  await A.waitForSelector('.twin', { timeout: 10000 });
  chk(T().state === 'done', 'finished');
  await A.waitForTimeout(800);
  chk(Object.values(T().log || {}).some(e => e.k === 'zero' && typeof e.t === 'number'), 'the decision is in the log ' + JSON.stringify(T().log || null));
  await B.waitForSelector('.twin', { timeout: 10000 }); await C.waitForSelector('.twin', { timeout: 10000 });
  await A.waitForTimeout(2500);
  await shot(A, 't-end-a'); await shot(B, 't-end-b');
  if (SHOT) await A.screenshot({ path: SHOT + '/t-end-full.png', fullPage: true });
  const pts = {}; winners.forEach(k => pts[k] = (pts[k] || 0) + 1);
  const best = Math.max(...Object.values(pts));
  const champs = Object.keys(pts).filter(k => pts[k] === best);
  const winText = await A.textContent('.twin');
  chk(champs.some(k => winText.includes({ hisham: 'هشام', samy: 'سامي', mona: 'منى' }[k])) || /مناصفة/.test(winText), 'winner shown: ' + winText.trim());
  // ratings: each player who played gets the games once
  const rk = k => db.get('halfchess/rank/blitz/' + k);
  for (const k of ['hisham', 'samy', 'mona']) {
    const played = games().filter(m => m.src === 'game' && (m.a === k || m.b === k)).length;
    chk(rk(k) && rk(k).g === played, k + ': rating moved for ' + played + ' games (' + (rk(k) && rk(k).r) + ')');
    chk(!played || (T().p[k].from === 1200 && T().p[k].to === rk(k).r), k + ': from and to stored');
  }
  chk(/تقييمك اتغير من/.test(await text(A)), 'the winner screen says how the rating changed');
  const before = JSON.stringify([rk('hisham'), rk('samy'), rk('mona')]);
  await A.reload(); await A.waitForSelector('.twin', { timeout: 10000 }); await A.waitForTimeout(1500);
  chk(JSON.stringify([rk('hisham'), rk('samy'), rk('mona')]) === before, 'a reload comes back to it and does not rate again');

  // a days league: record a result, the other confirms it
  await A.click('[data-d=back]'); await A.waitForSelector('#duoMenu [data-t=new]');
  await A.waitForSelector('.tcard'); chk(/خلصت/.test(await text(A)), 'finished section in the list'); await shot(A, 't-list');
  await A.click('#duoMenu [data-t=new]');
  await A.click('#duoMenu [data-t=next]');
  await A.click('[data-t=set][data-k=n][data-v="3"]'); await A.click('[data-t=set][data-k=mode][data-v=days]');
  await A.click('#duoMenu [data-t=next]');
  chk(/المهلة لكل جولة/.test(await text(A)), 'days: limit per round'); await shot(A, 't-days3');
  await A.click('#duoMenu [data-t=next]'); await A.click('[data-t=create]');
  await A.waitForSelector('#duoMenu .dcode');
  const code2 = (await A.textContent('#duoMenu .dcode')).trim();
  const T2 = () => db.get('halfchess/tour/' + code2);
  for (const p of [B, C]) {
    await p.click('[data-d=back]'); await p.waitForSelector('#duoMenu [data-t=join]');
    await p.click('#duoMenu [data-t=join]'); await p.fill('#tourCode', code2); await p.click('#dlg [data-v=go]');
    await p.waitForSelector('#duoMenu .dcode');
  }
  await A.waitForSelector('[data-t=start]:not([disabled])'); await A.click('[data-t=start]'); await A.click('[data-t=startnow]');
  await A.waitForSelector('#duoMenu .ttabs');
  const m2 = Object.entries(T2().m).map(([id, m]) => Object.assign({ id }, m)).filter(m => m.b);
  chk(m2.every(m => m.dl > Date.now()), 'every match has a deadline');
  const one = m2[0], X = P[one.a], Y = P[one.b];
  await X.waitForSelector('[data-t=say]'); const sayId = await X.getAttribute('[data-t=say]', 'data-m');
  const sm = Object.assign({ id: sayId }, T2().m[sayId]), Z = P[sm.a === X.key ? sm.b : sm.a];
  await X.click('[data-t=say]'); await shot(X, 't-say'); await X.click('#dlg .dact [data-v="' + (sm.a === X.key ? '1-0' : '0-1') + '"]');
  await Z.waitForSelector('[data-t=yes]', { timeout: 10000 }); await shot(Z, 't-confirm');
  chk(!T2().m[sayId].ok, 'not counted before the confirmation');
  await Z.click('[data-t=yes]');
  await X.waitForSelector('.tres.w', { timeout: 10000 });
  chk(T2().m[sayId].ok === true, 'confirmed result counts');
  // the reminder on the Play page
  await Y.goto('http://localhost:8765/index.html'); await Y.waitForSelector('#duoMenu .ttabs', { timeout: 10000 });
  chk(true, 'a reload returns to the running tournament');
  await Y.click('[data-d=back]'); await Y.waitForSelector('#duoMenu [data-t=new]'); await Y.click('[data-d=back]');
  await Y.click('#bnav [data-tab=play]');
  await Y.waitForSelector('#tourRemind', { timeout: 10000 });
  chk(true, 'reminder on the Play page: ' + (await Y.textContent('#tourRemind')).trim()); await shot(Y, 't-home');
  await Y.click('#tourRemind [data-act=touropen]'); await Y.waitForSelector('#duoMenu .ttabs', { timeout: 10000 });
  chk(true, 'the reminder opens the tournament');
  // withdraw: with two left the tournament closes
  await C.waitForSelector('[data-t=quit]'); await C.click('[data-t=quit]'); await C.click('#dlg [data-v=go]');
  for (let i = 0; i < 40 && T2().state === 'run'; i++) await A.waitForTimeout(250);
  await A.waitForSelector('#duoMenu .tst', { timeout: 10000 });
  /* either every game now has a score (finished) or games are left that nobody can play with two players (closed) */
  const openLeft = Object.values(T2().m).some(m => m.b && !m.res && m.a !== C.key && m.b !== C.key);
  chk(T2().state === (openLeft ? 'closed' : 'done'), 'with two players left it ends: ' + T2().state); await shot(A, 't-closed');

  // 8 names: groups suggested, the wizard shows the semi-final choice
  await A.click('[data-d=back]'); await A.waitForSelector('#duoMenu [data-t=new]'); await A.click('#duoMenu [data-t=new]'); await A.click('#duoMenu [data-t=next]');
  await A.click('[data-t=set][data-k=n][data-v="8"]');
  chk(/مجموعتين ثم نهائي/.test(await A.textContent('.tsug')), 'two groups suggested for 8'); await shot(A, 't-step2-8');
  await A.click('#duoMenu [data-t=next]');
  chk(await A.$('[data-t=set][data-k=semi]') !== null, 'semi-final choice with 8');
  chk(!errs.length, 'no page errors ' + errs.join(' | '));
  await br.close(); db.close();
  console.log(bad ? bad + ' FAILED' : 'ALL OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
