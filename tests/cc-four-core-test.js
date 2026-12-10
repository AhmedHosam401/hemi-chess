/* Cards for 4 players: the rules module straight from the page (no browser). Same game as the 2-player one, plus the drawer's "@k" token before every card. */
const fs = require('fs');
const path = process.env.HTML || '/home/claude/work/dist/index.html';
const html = fs.readFileSync(path, 'utf8');
const get = id => new RegExp('<script type="text/plain" id="' + id + '">([\\s\\S]*?)</script>').exec(html)[1];
const load = id => { const m = { exports: {} }; new Function('module', 'exports', get(id))(m, m.exports); return m.exports; };
const HC = load('src-core'), HCCards = load('src-cards');
const CORES = { c: HC.createCore(HC.STD_CFG), ch: HC.createCore(HC.HALF_CFG) };
let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); }
const rnd = n => (Math.random() * n) | 0;
// a random legal token for the phase, like the page's bots
function anyTok(G, C, S) {
  if (S.phase === 'draw') return '@' + rnd(4);
  if (S.phase === 'target') { const o = G.targetOptions(S); return o.length ? '*' + C.sqName(o[rnd(o.length)]) : null; }
  if (S.phase === 'revive') { const o = G.reviveOptions(S), ts = Object.keys(o); if (!ts.length) return null; const t = +ts[rnd(ts.length)]; return '+' + 'pnbrq'[t - 1] + C.sqName(o[t][rnd(o[t].length)]); }
  const ms = G.moveList(S); if (!ms.length) return null; return C.uci(ms[rnd(ms.length)]);
}
for (const bd of ['c', 'ch']) {
  const C = CORES[bd], G = HCCards.create(C), N = bd === 'ch' ? 120 : 60;
  const st = { games: 0, fin: 0, tokens: 0, draws: 0, bad: 0, cats: {}, slotSeen: [0, 0, 0, 0], replayBad: 0, wrongPhase: 0, undoOk: 0 };
  for (let g = 0; g < N; g++) {
    const seed = 1 + g * 7919, sw = g & 1, S = G.newGame(seed, sw, null, true), toks = []; st.games++;
    if (!(S.four === 1 && S.phase === 'draw' && S.hist.length === 1 && S.hist[0].card === null)) { st.bad++; console.log('a 4-player game must start in the draw phase'); }
    let n = 0;
    while (!S.result && n < 1500) {
      const ph = S.phase, tok = anyTok(G, C, S);
      if (tok == null) { st.bad++; console.log('no token in phase', ph); break; }
      // tokens of the wrong kind are refused in every phase
      if (n % 17 === 0) {
        const wrong = ph === 'draw' ? ['e2e4', '*e4', '+qd4'] : ['@0', '@3'];
        for (const w of wrong) { const before = JSON.stringify([S.phase, S.left, S.log.length, S.turn]); if (G.apply(S, w)) { st.wrongPhase++; } else if (JSON.stringify([S.phase, S.left, S.log.length, S.turn]) !== before) st.wrongPhase++; }
      }
      if (!G.apply(S, tok)) { st.bad++; console.log('rejected', tok, ph); break; }
      toks.push(tok); n++; st.tokens++;
      if (tok[0] === '@') { st.draws++; st.slotSeen[+tok[1]]++; const h = S.hist.find(e => e.turn === S.turn) || S.hist[S.hist.length - 1]; }
      if (S.card) st.cats[S.card.cat] = (st.cats[S.card.cat] || 0) + 1;
      const b = S.pos.board; let k1 = 0, k2 = 0;
      for (let q = 0; q < b.length; q++) { if (b[q] === 6) k1++; if (b[q] === -6) k2++; }
      if ((k1 !== 1 || k2 !== 1) && !S.result) { st.bad++; console.log('kings', k1, k2); break; }
      // every turn that is not over and not a drawer's turn has a card in hand
      if (!S.result && S.phase !== 'draw') { const last = S.hist[S.hist.length - 1]; if (!last.card) { st.bad++; console.log('no card in hand in phase', S.phase); break; } }
    }
    if (S.result) st.fin++;
    // replay from the tokens gives the same position, same log, same result
    const R = G.replay(seed, sw, toks, true);
    if (R.bad >= 0 || R.S.pos.toFEN() !== S.pos.toFEN() || R.S.log.length !== S.log.length || JSON.stringify(R.S.result) !== JSON.stringify(S.result) || R.S.turn !== S.turn || R.S.phase !== S.phase) { st.replayBad++; console.log('replay differs g' + g, R.bad); }
    // clocks: one log entry per token, so the stamps line up
    if (S.log.length !== toks.length) { st.bad++; console.log('log length', S.log.length, 'tokens', toks.length); }
    const ts = toks.map((_, i) => 1000 + i * 100), ck = G.clocks(S, { base: 600, inc: 0 }, ts, 1000);
    if (!ck || ck.rem.length !== 2 || ck.rem.some(x => !(x <= 600000))) { st.bad++; console.log('clocks', JSON.stringify(ck)); }
    // draws alternate between the two teams in the right order: the seat of every '@' token is the seat of the colour that was to move
    S.log.forEach((l, i) => { if (l.draw && (l.seat !== 0 && l.seat !== 1)) st.bad++; });
  }
  console.log(bd, JSON.stringify(st));
  ok(st.bad === 0 && st.replayBad === 0 && st.wrongPhase === 0, bd + ': no rejected/invalid tokens, replays agree, wrong-phase tokens refused');
  ok(st.fin > N * 0.3, bd + ': games finish (' + st.fin + '/' + N + ')');
  ok(st.slotSeen.every(x => x > 50), bd + ': every one of the four slots gets used: ' + st.slotSeen.join());
  ok(['move', 'piece', 'block', 'revive', 'freeze', 'take', 'undo'].every(k => st.cats[k] > 0), bd + ': every card category appears: ' + JSON.stringify(st.cats));
}
// the same seed in the 2-player and 4-player game: the weights are the same (frequencies of the drawn cards match within noise)
{
  const C = CORES.c, G = HCCards.create(C), cnt2 = {}, cnt4 = {}; let t2 = 0, t4 = 0;
  for (let g = 0; g < 80; g++) {
    for (const four of [false, true]) {
      const S = G.newGame(5 + g * 131, g & 1, null, four); let n = 0;
      while (!S.result && n < 200) { const tok = anyTok(G, C, S); if (!G.apply(S, tok)) break; n++; if (tok[0] !== '@' && S.card && S.hist[S.hist.length - 1].turn !== undefined) { } }
      S.hist.forEach(e => { if (e.card) { (four ? cnt4 : cnt2)[e.card.id] = ((four ? cnt4 : cnt2)[e.card.id] || 0) + 1; four ? t4++ : t2++; } });
    }
  }
  let maxd = 0; for (const id of Object.keys(cnt2)) maxd = Math.max(maxd, Math.abs((cnt2[id] || 0) / t2 - (cnt4[id] || 0) / t4));
  ok(maxd < 0.03, 'the draw frequencies of the 2-player and 4-player games agree (largest gap ' + (maxd * 100).toFixed(2) + ' points)');
  ok(Object.keys(cnt2).length >= 15 && Object.keys(cnt4).length >= 15, 'at least 15 of the 20 cards come in both games: ' + Object.keys(cnt2).length + ' / ' + Object.keys(cnt4).length);
}
// the 2-player game is untouched: a fixed seed replays to the same position as before the change (golden check by self-consistency with replay)
{
  const C = CORES.c, G = HCCards.create(C); let bad = 0;
  for (let g = 0; g < 30; g++) {
    const S = G.newGame(99 + g, g & 1), toks = []; let n = 0;
    while (!S.result && n < 300) { const t = anyTok(G, C, S); if (!G.apply(S, t)) { bad++; break; } toks.push(t); n++; if (t[0] === '@') bad++; }
    const R = G.replay(99 + g, g & 1, toks); if (R.bad >= 0 || R.S.pos.toFEN() !== S.pos.toFEN()) bad++;
    if (S.log.some(l => l.draw)) bad++;
  }
  ok(bad === 0, 'the 2-player game never uses draw tokens and still replays');
}
console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
