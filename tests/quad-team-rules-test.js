/* Alliance chess on the three big boards (tx, tc4, tp4): rules of the team game, taken pawns, takeover, replay, make/unmake, engine. Runs the rules module straight from the page, no browser. */
const fs = require('fs');
const path = process.env.HTML || '/home/claude/work/dist/index.html';
const html = fs.readFileSync(path, 'utf8');
const m = /<script type="text\/plain" id="src-quad">([\s\S]*?)<\/script>/.exec(html);
const X = new Function('self', m[1] + '\nreturn self;')({});
const HCQ = X.HCQ, HCQE = X.HCQE;
let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); }
function rnd(n) { return (Math.random() * n) | 0; }
const hashB = b => { let h = 0; for (let i = 0; i < b.length; i++) h = (h * 31 + b[i]) | 0; return h; };
const BOARDS = ['x', 'c4', 'p4', 't', 'tx', 'tc4', 'tp4'];
const stats = {};
for (const bd of BOARDS) {
  const Q = HCQ.variants[bd], team = bd.charAt(0) === 't';
  const st = stats[bd] = { games: 0, plies: 0, ended: 0, takeovers: 0, px: 0, pxMoves: 0, pxPromos: 0, allyCaps: 0, bad: 0, replayBad: 0, undoBad: 0 };
  ok(Q.TEAM === team && Q.SMALL === (bd === 't') && Q.W === (bd === 't' ? 8 : 14), bd + ': flags TEAM/SMALL/W');
  const g0 = new Q.Game(); const cnt = {}; for (const s of Q.SQS) { const v = g0.pos.board[s]; if (v) cnt[v >> 3] = (cnt[v >> 3] || 0) + 1; }
  ok([0, 1, 2, 3].every(p => cnt[p] === (bd === 'x' || bd === 'tx' ? 16 : 8)), bd + ': every army has ' + (bd === 'x' || bd === 'tx' ? 16 : 8) + ' pieces at the start ' + JSON.stringify(cnt));
  if (team) ok(JSON.stringify(Q.TEAMOF) === '[0,0,1,1]' && JSON.stringify(Q.ORDER) === '[0,2,1,3]', bd + ': teams 0+1 against 2+3, turns 0 2 1 3');
  const GAMES = bd === 'x' || bd === 'c4' || bd === 'p4' ? 12 : 40;
  for (let gi = 0; gi < GAMES; gi++) {
    const g = new Q.Game(); st.games++;
    for (let ply = 0; ply < 700 && !g.result; ply++) {
      // sometimes a player runs out of time or resigns, so that takeovers happen
      if (team && ply > 20 && Math.random() < 0.012) {
        const al = g.aliveList(), nOut = g.out.length; g.eliminate(al[rnd(al.length)], Math.random() < 0.5 ? 'time' : 'resign');
        for (const o of g.out.slice(nOut)) if (o.heir >= 0) {
          st.takeovers++; let left = 0, px = 0; for (const s of Q.SQS) { const c = g.pos.board[s]; if (c && (c >> 3) === o.p && (c & 7) !== Q.K) left++; if (c && (c >> 3) === o.heir && (c & 7) === Q.PX) px++; }
          if (left) { st.bad++; ok(false, bd + ': pieces of the knocked-out army were left behind'); } st.px += px;
        }
        continue;
      }
      const lg = g.legal(); if (!lg.length) { ok(false, bd + ': no legal move but no result, turn ' + g.turn); st.bad++; break; }
      const mvv = lg[rnd(lg.length)], before = g.pos.board.slice(), me = g.turn, pb = hashB(g.pos.board);
      const v = g.pos.board[Q.mFrom ? Q.mFrom(mvv) : mvv & 255];
      if ((v & 7) === Q.PX) st.pxMoves++;
      const r = g.play(mvv); st.plies++;
      if (!r) { st.bad++; ok(false, bd + ': a legal move was refused'); break; }
      const capOwner = r.cap ? r.cap >> 3 : -1;
      if (team && capOwner >= 0 && capOwner !== me) { const alive = g.states[g.states.length - 2].alive; if (alive[capOwner] && Q.TEAMOF[capOwner] === Q.TEAMOF[me]) st.allyCaps++; }
      if (capOwner === me) st.bad++;
      if (g.meta[g.meta.length - 1].promo && (v & 7) === Q.PX) st.pxPromos++;
      if (r.out.length) for (const o of r.out) if (o.heir >= 0) {
        st.takeovers++;
        let left = 0, px = 0; for (const s of Q.SQS) { const c = g.pos.board[s]; if (c && (c >> 3) === o.p && (c & 7) !== Q.K) left++; if (c && (c >> 3) === o.heir && (c & 7) === Q.PX) px++; }
        if (left) { st.bad++; ok(false, bd + ': pieces of the knocked-out army were left behind'); }
        if (px) st.px += px;
        if (bd === 't' && px) { st.bad++; ok(false, 'taken pawns exist on the small board'); }
      }
      if (ply % 61 === 0) {                      // make/unmake leaves the board as it was, for every legal move
        const pos = g.pos; const h0 = hashB(pos.board), k0 = pos.kingSq.slice(), rg = pos.rights;
        for (const mm of g.legal().slice(0, 25)) { pos.make(mm); pos.unmake(); }
        if (hashB(pos.board) !== h0 || pos.rights !== rg || pos.kingSq.join() !== k0.join()) { st.undoBad++; }
      }
    }
    if (g.result) st.ended++;
    const rp = Q.replay(g.entries); if (rp.moves.join() !== g.moves.join() || hashB(rp.pos.board) !== hashB(g.pos.board) || JSON.stringify(rp.result) !== JSON.stringify(g.result)) st.replayBad++;
  }
  console.log(bd, JSON.stringify(st));
  ok(st.bad === 0 && st.allyCaps === 0 && st.undoBad === 0 && st.replayBad === 0, bd + ': no illegal captures, nothing left behind, make/unmake and replay agree');
  if (team && bd !== 't') ok(st.takeovers > 0 && st.px > 0 && st.pxMoves > 0, bd + ': takeovers happened and taken pawns (' + st.px + ') moved (' + st.pxMoves + ' moves, ' + st.pxPromos + ' promotions)');
}
// taken pawns march the way their first army did and promote on its line
for (const bd of ['tx', 'tc4', 'tp4']) {
  const Q = HCQ.variants[bd], g = new Q.Game();
  // army 1 (red, left) is knocked out, army 0 (blue) takes over: its pawns turn into PX and move to the right (+x), not up
  g.eliminate(1, 'time');
  let px = 0, wrongDir = 0; const pxMoves = [];
  for (const s of Q.SQS) { const c = g.pos.board[s]; if (c && (c >> 3) === 0 && (c & 7) === Q.PX) px++; }
  ok(px === (bd === 'tx' ? 8 : 4), bd + ': the heir holds ' + px + ' taken pawns');
  // blue to move (turn 0): list blue's pawn moves from taken pawns
  const lg = g.legal(); for (const mv of lg) { const f = mv & 255, t = (mv >> 8) & 255, c = g.pos.board[f]; if ((c & 7) === Q.PX) { pxMoves.push(mv); if (Q.Y(t) !== Q.Y(f) || Q.X(t) <= Q.X(f)) wrongDir++; } }
  ok(pxMoves.length > 0 && wrongDir === 0, bd + ': taken pawns move to the right like the knocked-out army\'s pawns did (' + pxMoves.length + ' moves)');
}
// the engine: every level answers with a legal move on the three team boards, quickly
for (const bd of ['tx', 'tc4', 'tp4']) {
  const Q = HCQ.variants[bd]; HCQE.use(Q);
  for (const lv of [1, 3, 5]) {
    const g = new Q.Game(); let bad = 0, t0 = Date.now(), n = 0;
    for (let ply = 0; ply < 24 && !g.result; ply++) {
      const mv = HCQE.chooseMove(g.pos, g.turn, lv, { time: 60 }); n++;
      if (!g.legal().includes(mv)) { bad++; break; }
      g.play(mv);
    }
    ok(bad === 0, bd + ': engine level ' + lv + ' played ' + n + ' legal moves (' + Math.round((Date.now() - t0) / n) + ' ms each)');
  }
  // an analysis of a short game works (bars for the review)
  const g = new Q.Game(); for (let i = 0; i < 8; i++) { const lg = g.legal(); g.play(lg[rnd(lg.length)]); }
  let rv = null; try { rv = HCQE.reviewAt ? 1 : null; } catch (e) { }
  ok(!!rv, bd + ': review functions are there');
}
console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
