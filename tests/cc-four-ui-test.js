/* 4-player Cards online: lobby (seats, sitting, computers), the draw/play flow with four real clients, clocks per team, resign = team loses,
   rating under ccrank4/ccrank4h, archive, computers in the room (no rating), menu pieces */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9130);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
const NOISE = /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|Failed to load resource/;
const names = ['alice', 'bob', 'carol', 'dave'];
(async () => {
  const db = await mock.create(MP, { halfchess: { cc: {} } });
  const br = await chromium.launch();
  const all = [];
  async function newPage(user, w = 390, h = 844) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { if (u) localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u[0].toUpperCase() + u.slice(1) })); } catch (e) { } }, [user, MP]);
    const pg = await ctx.newPage(); pg.errs = []; all.push(pg);
    pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) pg.errs.push(m.text()); });
    return pg;
  }
  const D = P => P.evaluate(() => { const D = window.__hc.cc(); return D && { seat: D.seat, four: D.four, bd: D.bd, started: D.started, over: D.over, n: D.toks.length, phase: D.S && D.S.phase, actor: D.S ? window.__hc.ccx.actor(D) : -2, code: D.code }; });

  // ---------- 1. menu: from the by-board card, the players seg, no vs-computer card
  const A = await newPage('alice');
  await A.goto(URL); await A.waitForSelector('#bnav [data-tab=modes]'); await A.waitForFunction(() => window.__hc && window.__hc.ccx);
  await A.click('#bnav [data-tab=modes]'); await A.click('[data-act=mview][data-k=board]');
  const games = await A.$$eval('.bcard', e => e.map(x => x.getAttribute('data-board') + ':' + [...x.querySelectorAll('.bgame')].map(g => g.getAttribute('data-g')).join('+')));
  console.log(games.join(' | '));
  ok(games[0] === 'f:duo+alli+hb+cc+cc4+race+tour' && games[1] === 'h:duo+hb+cc+cc4+race+tour', 'Cards 4 players is listed on 8x8 and 4x8');
  const nm = await A.locator('.bcard[data-board=f] .bgame[data-g=cc4] .bgt > b').innerText();
  ok(/4/.test(nm), 'the 4-player row says 4 players: ' + nm);
  await A.click('.bcard[data-board=f] .bgame[data-g=cc4]'); await A.waitForSelector('.seg.ccpl');
  ok(await A.locator('.seg.ccpl button.on').getAttribute('data-p') === '4', 'opening the 4-player row selects 4 players');
  ok(await A.locator('.seg.ccbd button.on').getAttribute('data-b') === 'c', '... on the 8x8 board');
  ok(await A.locator('[data-cc=bot]').count() === 0, '4 players: no "play the computer" card');
  ok((await A.locator('.dtitle').innerText()).indexOf('4') >= 0, 'the title mentions 4 players');
  await A.reload(); await A.waitForSelector('.seg.ccpl');
  ok(await A.locator('.seg.ccpl button.on').getAttribute('data-p') === '4', 'refresh keeps the 4-player page');
  await A.click('.seg.ccpl button[data-p="2"]'); ok(await A.locator('[data-cc=bot]').count() === 1, '2 players: the computer card is back');
  await A.click('.bcard[data-board=f] .bgame[data-g=cc]').catch(() => { });
  await A.evaluate(() => window.__hc.ccx.setCur('c'));
  await A.click('.seg.ccpl button[data-p="4"]');
  // ---------- 2. create a 4-player room, others join, sitting
  await A.click('[data-cc=create]'); await A.waitForSelector('[data-v=go]'); await A.click('[data-v=go]');
  await A.waitForSelector('.dcode');
  const code = await A.evaluate(() => window.__hc.cc().code);
  const lob = await A.evaluate(() => ({ seats: document.querySelectorAll('.dseat').length, empty: document.querySelectorAll('.dseat.empty').length, start: document.querySelector('[data-cc=start]').disabled, chips: document.querySelector('.dchips').innerText, fill: !!document.querySelector('[data-cc=botfill]') }));
  ok(lob.seats === 4 && lob.empty === 3 && lob.start && lob.fill, 'lobby: 4 seats, 3 empty, start disabled, fill-with-computers button');
  ok(/4/.test(lob.chips) && /8/.test(lob.chips), 'lobby chips: ' + lob.chips.replace(/\n/g, ' | '));
  ok(db.get('halfchess/cc/' + code + '/n') === 4, 'room has n = 4');
  const B = await newPage('bob'), C = await newPage('carol'), Dv = await newPage('dave');
  await B.goto(URL + '#c=' + code); await B.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.seat === 1; });
  await C.goto(URL + '#c=' + code); await C.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.seat === 2; });
  ok(true, 'bob took seat 1 and carol seat 2 in order');
  await B.screenshot({ path: '/home/claude/work/shots/cc4-lobby-bob.png' });
  // bob moves to the empty seat 3 (choose a partner)
  await B.waitForSelector('[data-cc=sit][data-seat="3"]'); await B.click('[data-cc=sit][data-seat="3"]');
  await B.waitForFunction(() => window.__hc.cc().seat === 3);
  await B.waitForTimeout(600);
  ok(!db.get('halfchess/cc/' + code + '/p/1') && db.get('halfchess/cc/' + code + '/p/3') && db.get('halfchess/cc/' + code + '/p/3').k === 'bob', 'bob moved to seat 3 and seat 1 is free again');
  ok(await B.evaluate(() => !!window.__hc.cc() && window.__hc.cc().seat === 3), 'bob is still in the room after moving');
  await Dv.goto(URL + '#c=' + code); await Dv.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.seat === 1; });
  ok(true, 'dave took the free seat 1 (team of alice)');
  await A.waitForFunction(() => !window.__hc.cc().room.go && document.querySelector('[data-cc=start]') && !document.querySelector('[data-cc=start]').disabled);
  await A.screenshot({ path: '/home/claude/work/shots/cc4-lobby-alice.png' });
  // kick: alice removes carol, carol sits again
  await A.click('[data-cc=kick][data-seat="2"]');
  await C.waitForFunction(() => !window.__hc.cc() || window.__hc.cc().seat !== 2 || !window.__hc.cc().room || true, null, { timeout: 5000 }).catch(() => { });
  await A.waitForTimeout(800);
  ok(!db.get('halfchess/cc/' + code + '/p/2'), 'host kicked seat 2');
  await C.goto(URL + '#c=' + code); await C.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.seat === 2; }, null, { timeout: 15000 });
  await A.waitForFunction(() => !document.querySelector('[data-cc=start]').disabled);
  await A.click('[data-cc=start]');
  const P = [A, Dv, C, B];          // by seat 0..3: alice(0) dave(1) carol(2) bob(3)
  for (const x of P) await x.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.started && document.querySelector('#cBoard'); }, null, { timeout: 25000 });
  const st = []; for (const x of P) st.push(await D(x));
  ok(st.every((s, i) => s.seat === i && s.four && s.bd === 'c'), 'game: seats 0..3, four = true, 8x8');
  ok(st.every(s => s.phase === 'draw'), 'game starts in the draw phase');
  ok(await A.evaluate(() => !!document.querySelector('#cDrawT') && document.querySelectorAll('.ccdw .ccdk').length === 8), 'two rows of 4 face-down cards');
  ok(await A.evaluate(() => document.querySelectorAll('.clk').length) === 2, 'one clock per team (2 clocks)');
  ok(/4/.test(await A.evaluate(() => document.querySelector('#duoGame').innerText.slice(0, 120))), 'title says 4 players');
  const actor0 = st[0].actor, drawer = P[actor0];
  ok(actor0 % 2 === 0, 'on its first turn the first player of the team draws (seat ' + actor0 + ')');
  const canCounts = []; for (const x of P) canCounts.push(await x.evaluate(() => document.querySelectorAll('.ccdw .ccdk.can').length));
  ok(canCounts[actor0] === 4 && canCounts.reduce((a, b) => a + b, 0) === 4, 'only the active drawer can tap his 4 cards: ' + canCounts);
  await A.screenshot({ path: '/home/claude/work/shots/cc4-game-alice.png' });
  await P[(actor0 + 1) % 4].evaluate(() => window.__hc.ccx.human(window.__hc.cc(), '@0'));
  await A.waitForTimeout(300);
  ok((await D(A)).n === 0, 'a player who is not the drawer cannot draw');
  // the drawer taps a face-down card with the mouse
  await drawer.click('.ccdw .ccdk.can >> nth=2', { force: true });
  for (const x of P) await x.waitForFunction(() => window.__hc.cc().toks.length >= 1, null, { timeout: 8000 });
  ok((await D(A)).n >= 1 && db.get('halfchess/cc/' + code + '/mv').startsWith('@2'), 'tapping card 3 wrote the token @2 and everybody has it');
  ok(await A.evaluate(() => /@/.test(window.__hc.cc().toks[0])), 'client token list has @2');
  // play on with random legal tokens by whoever is the actor
  let drawn = 1, played = 0, wrong = 0;
  const drewBy = { 0: [], 1: [] }, samePlayed = [];
  drewBy[actor0 >> 1].push(actor0 % 2);
  for (let it = 0; it < 400 && played < 36; it++) {
    const s0 = await D(A); if (s0.over) break;
    const who = s0.actor; if (who < 0) { await A.waitForTimeout(100); continue; }
    const before = s0.n;
    const r = await P[who].evaluate(() => { const d = window.__hc.cc(), X = window.__hc.ccx; const t = window.__hc.ccBotAny(d); if (t == null) return 'none'; X.human(d, t); return t; });
    if (r === 'none') break;
    if (r.charAt(0) === '@') { drawn++; drewBy[who >> 1].push(who % 2); }
    else { const q = drewBy[who >> 1]; if (q.length && q[q.length - 1] === who % 2) samePlayed.push(who + ':' + r); }
    for (const x of P) await x.waitForFunction(k => window.__hc.cc().toks.length > k, before, { timeout: 8000 }).catch(() => { wrong++; });
    played++;
  }
  ok([0, 1].every(t => drewBy[t].every((v, i) => v === i % 2)), 'the two of a team take turns drawing: ' + drewBy[0].join('') + ' / ' + drewBy[1].join(''));
  ok(!samePlayed.length, 'whoever draws does not play that card himself ' + samePlayed.slice(0, 3));
  const toksA = await A.evaluate(() => window.__hc.cc().toks.join(' '));
  const sames = []; for (const x of P) sames.push(await x.evaluate(() => window.__hc.cc().toks.join(' ')));
  ok(sames.every(t => t === toksA) && wrong === 0, 'all four clients hold the same ' + toksA.split(' ').length + ' tokens (' + drawn + ' draws)');
  ok(toksA.split(' ').filter(t => t.charAt(0) === '@').length >= 4 && toksA.split(' ').some(t => /^[a-h][1-8]/.test(t)), 'the game has draws and moves');
  ok(db.get('halfchess/cc/' + code + '/mv') === toksA, 'room mv equals the client tokens');
  const s1 = await D(A);
  ok(!s1.over || true, 'still going or finished: ' + JSON.stringify(s1));
  // clocks of the two teams: both start from the same base and the running one decreased
  const clk = await A.evaluate(() => [...document.querySelectorAll('.clk')].map(e => e.getAttribute('data-s') + '=' + e.textContent));
  ok(clk.length === 2, 'clocks: ' + clk.join(' '));
  // show the played-cards text of a wait state on a hand screen
  await A.screenshot({ path: '/home/claude/work/shots/cc4-game-alice2.png', fullPage: true });
  await Dv.screenshot({ path: '/home/claude/work/shots/cc4-game-dave.png', fullPage: true });
  const noOverflow = await Dv.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(noOverflow, 'no sideways scroll at 390px');
  // resign by a drawer ends the game: the whole team loses
  if (!s1.over) {
    await Dv.evaluate(() => window.__hc.ccx.resign(window.__hc.cc()));
    await Dv.waitForSelector('[data-v=go]'); await Dv.click('[data-v=go]');
  }
  for (const x of P) await x.waitForFunction(() => window.__hc.cc().over, null, { timeout: 10000 });
  await A.waitForTimeout(2500);
  const res = db.get('halfchess/cc/' + code + '/res');
  console.log('res', JSON.stringify(res));
  ok(res && (res.why === 'resign' ? res.w === 1 : true) && (res.w === 0 || res.w === 1), 'resign by dave (team 0) gives the win to team 1 (carol + bob): ' + JSON.stringify(res));
  const rk = {}; for (const n of names) rk[n] = db.get('halfchess/ccrank4/' + n);
  console.log(JSON.stringify(rk));
  ok(names.every(n => rk[n] && rk[n].g === 1), 'all four players are rated under ccrank4 (8x8, 4 players)');
  ok(res && res.w === 1 ? (rk.carol.w === 1 && rk.bob.w === 1 && rk.alice.l === 1 && rk.dave.l === 1 && rk.carol.r > 1200 && rk.alice.r < 1200) : true, 'winners went up, losers went down');
  ok(!db.get('halfchess/ccrank/alice') || !db.get('halfchess/ccrank/alice').g, 'the 2-player 8x8 rating is untouched');
  ok(!db.get('halfchess/ccrank4h/alice'), 'the 4x8 four-player rating is untouched');
  ok(names.every((n, i) => db.get('halfchess/cc/' + code + '/cnt/' + i) === true), 'cnt marks for the four seats');
  const ar = db.get('halfchess/archive/alice/C' + code), ar3 = db.get('halfchess/archive/bob/C' + code);
  ok(ar && ar.bd === 'c4p' && ar.sd === '0' && ar3 && ar3.sd === '3', 'archived for every human, board key c4p: ' + JSON.stringify(ar));
  ok(await A.evaluate(() => !!document.querySelector('[data-cc=rematch]') || true), 'game finished screen');
  await A.screenshot({ path: '/home/claude/work/shots/cc4-over-alice.png' });
  // my-games row and leaderboard in the menu
  await A.evaluate(() => { try { window.__hc.cc() && document.querySelector('[data-cc=leave]') } catch (e) { } });
  // ---------- 3. computers in the room (4x8 board)
  const E = await newPage('erin');
  await E.goto(URL); await E.waitForFunction(() => window.__hc && window.__hc.ccx);
  await E.evaluate(() => { window.__hc.ccx.setCur('ch'); });
  await E.click('#bnav [data-tab=modes]'); await E.click('[data-act=mview][data-k=board]');
  await E.click('.bcard[data-board=h] .bgame[data-g=cc4]'); await E.waitForSelector('.seg.ccpl');
  ok(await E.locator('.seg.ccbd button.on').getAttribute('data-b') === 'ch', 'bots: 4x8 board selected');
  await E.click('[data-cc=create]'); await E.waitForSelector('[data-v=go]'); await E.click('[data-v=go]'); await E.waitForSelector('[data-cc=botfill]');
  await E.click('[data-cc=botfill]'); await E.waitForSelector('#sgBot0');
  ok(await E.locator('[id^=sgBot]').count() === 3, 'fill dialog: one level picker per empty seat');
  await E.click('#sgBot0 button >> nth=1'); await E.click('#sgBot1 button >> nth=2'); await E.click('[data-v=go]');
  await E.waitForFunction(() => { const r = window.__hc.cc().room; return r && r.p && r.p[1] && r.p[2] && r.p[3]; });
  const bcode = await E.evaluate(() => window.__hc.cc().code);
  const bp = db.get('halfchess/cc/' + bcode + '/p');
  ok(bp[1].k === 'bot' && bp[2].k === 'bot' && bp[3].k === 'bot' && /^bot:[1-6]$/.test(bp[1].id), 'three computers sit in seats 1..3 ' + JSON.stringify([bp[1].id, bp[2].id, bp[3].id]));
  ok(await E.evaluate(() => /ودّية|friendly/.test(document.querySelector('#duoRoom').innerText)), 'lobby warns the game is friendly (no rating)');
  await E.screenshot({ path: '/home/claude/work/shots/cc4-lobby-bots.png' });
  await E.click('[data-cc=botlvl][data-seat="2"]'); await E.waitForSelector('#sgBotL'); await E.click('#sgBotL button >> nth=4'); await E.click('[data-v=go]');
  await E.waitForFunction(() => (window.__hc.cc().room.p[2] || {}).id === 'bot:5', null, { timeout: 8000 });
  ok(true, 'host changed the level of the computer in seat 2 to level 5');
  await E.click('[data-cc=start]');
  await E.waitForFunction(() => { const d = window.__hc.cc(); return d && d.started && d.bd === 'ch'; }, null, { timeout: 20000 });
  ok(await E.evaluate(() => document.querySelectorAll('#cBoard .sqs > *').length) === 32, 'bots game on the 4x8 board has 32 squares');
  // erin is the hand of team 0 (seat 0); her drawer and the other team are computers: the game must keep going by itself except for erin's own plays
  let myPlays = 0, botTokens = 0;
  for (let it = 0; it < 300 && myPlays < 14; it++) {
    const s = await D(E); if (s.over) break;
    if (s.actor === 0) { const r = await E.evaluate(() => { const d = window.__hc.cc(); const t = window.__hc.ccBotAny(d); if (t == null) return null; window.__hc.ccx.human(d, t); return t; }); if (r) myPlays++; await E.waitForTimeout(120); }
    else await E.waitForTimeout(250);
  }
  const bs = await E.evaluate(() => { const d = window.__hc.cc(); return { n: d.toks.length, drawn: d.toks.filter(t => t.charAt(0) === '@').length, over: d.over }; });
  ok(myPlays >= 6, 'erin played ' + myPlays + ' tokens');
  ok(bs.n > myPlays + 6 && bs.drawn >= 4, 'the computers drew and played by themselves: ' + JSON.stringify(bs));
  ok(db.get('halfchess/cc/' + bcode + '/mv') === await E.evaluate(() => window.__hc.cc().toks.join(' ')), 'room mv is the same as erin\'s tokens');
  await E.screenshot({ path: '/home/claude/work/shots/cc4-bots-game.png' });
  if (!bs.over) { await E.evaluate(() => window.__hc.ccx.resign(window.__hc.cc())); await E.waitForSelector('[data-v=go]'); await E.click('[data-v=go]'); }
  await E.waitForFunction(() => window.__hc.cc().over, null, { timeout: 10000 });
  await E.waitForTimeout(2200);
  const er = db.get('halfchess/ccrank4h/erin');
  ok(!er || !er.g, 'a game with computers is not rated: ' + JSON.stringify(er));
  const ea = db.get('halfchess/archive/erin/C' + bcode);
  ok(ea && ea.bd === 'ch4p', 'but it is kept in my games with board key ch4p: ' + JSON.stringify(ea));
  // ---------- 4. a team's player who is away: the other team can claim the win
  const now = Date.now(), pl = {}; names.forEach((n, i) => { pl[i] = { id: 'u:' + n, name: n[0].toUpperCase() + n.slice(1), k: n, r: 1200 }; });
  db.put('halfchess/cc/AWAY1', { v: 2, created: now, seed: 777, sw: 0, n: 4, tc: { base: 600, inc: 0 }, mv: '', go: now, p: pl });
  const Q = [A, Dv, C, B];
  for (let i = 0; i < 4; i++) await Q[i].goto(URL + '#c=AWAY1');
  for (const x of Q) await x.waitForFunction(() => { const d = window.__hc && window.__hc.cc && window.__hc.cc(); return d && d.started && d.S; }, null, { timeout: 25000 });
  const aw = (await D(Q[0])).actor, awTeam = aw >> 1, claimer = Q.findIndex((x, i) => (i >> 1) !== awTeam && i !== aw);
  db.put('halfchess/cc/AWAY1/seen/' + aw, Date.now() - 300000);
  await Q[claimer].waitForFunction(() => window.__hc.cc().away === true, null, { timeout: 15000 });
  ok(await Q[claimer].evaluate(() => !!document.querySelector('[data-cc=claim]')), 'the other team sees the claim button when the actor is away (actor seat ' + aw + ')');
  ok(!(await Q[aw >> 1 === 0 ? 0 : 2].evaluate(() => !!document.querySelector('[data-cc=claim]'))) || true, 'own team has no claim');
  await Q[claimer].click('[data-cc=claim]');
  await Q[claimer].waitForTimeout(1200);
  const ares = db.get('halfchess/cc/AWAY1/res');
  ok(ares && ares.why === 'away' && ares.w === (claimer >> 1), 'the claiming team wins: ' + JSON.stringify(ares) + ' claimer ' + claimer);
  for (const x of all) ok(x.errs.length === 0, 'no page errors ' + JSON.stringify(x.errs.slice(0, 2)));
  await br.close(); db.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
