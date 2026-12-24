#!/usr/bin/env node
/* Mines 4x8 puzzles from self-play, using the game's own rules and engine (read out of index.html).
   usage: node gen-half.js <index.html> <out.jsonl> [seconds] [seed]
   One record per line, same shape as the 8x8 library: {i, f (before the opponent's move), m, r, t, o?} */
'use strict';
const fs = require('fs'), crypto = require('crypto');

const html = fs.readFileSync(process.argv[2], 'utf8');
function mod(id) {
  const tag = '<script type="text/plain" id="' + id + '">';
  const a = html.indexOf(tag);
  if (a < 0) throw new Error('missing ' + id);
  const s = a + tag.length, m = { exports: {} };
  new Function('module', html.slice(s, html.indexOf('</script>', s)))(m);
  return m.exports;
}
const HC = mod('src-core'), EN = mod('src-engine');
const C = HC.createCore(HC.HALF_CFG);
const deep = EN.createEngine(C, { ttBits: 18 });
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, FILES = 4, RANKS = 8;
const VAL = [0, 1, 3, 3, 5, 9, 99];
const AD = +(process.env.PZ_DEPTH || 7), VD = +(process.env.PZ_VERIFY || 10);

const OUT = process.argv[3], SECONDS = +(process.argv[4] || 60);
let seed = (+(process.argv[5] || 1) * 2654435761) >>> 0;
function rnd() {
  seed = (seed + 0x6D2B79F5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
Math.random = rnd;   /* the engine's noisy levels use it too */

/* ---------- board helpers ---------- */
const file = s => s % FILES, rank = s => (s / FILES) | 0;
const type = p => Math.abs(p), side = p => (p > 0 ? 1 : p < 0 ? -1 : 0);
function attacksOf(b, s) {
  const p = b[s], t = type(p), out = [];
  if (!p) return out;
  if (t === P) return C.PAWN_ATT[p > 0 ? 0 : 1][s].slice();
  if (t === N) return C.KNIGHT_T[s].slice();
  if (t === K) return C.KING_T[s].slice();
  const from = t === B ? 4 : 0, to = t === R ? 4 : 8;
  for (let k = from; k < to; k++) for (const x of C.RAYS[s][k]) { out.push(x); if (b[x]) break; }
  return out;
}
function attackers(b, s, by) {
  const out = [];
  for (let i = 0; i < b.length; i++) if (side(b[i]) === by && attacksOf(b, i).indexOf(s) >= 0) out.push(i);
  return out;
}
/* attacked and either undefended or takeable by something cheaper */
function inBadSpot(b, s) {
  const me = side(b[s]);
  const att = attackers(b, s, -me);
  if (!att.length) return false;
  if (!attackers(b, s, me).length) return true;
  return att.some(a => type(b[a]) !== K && VAL[type(b[a])] < VAL[type(b[s])]);
}
function between(a, c) {
  for (let k = 0; k < 8; k++) {
    const ray = C.RAYS[a][k], i = ray.indexOf(c);
    if (i >= 0) return ray.slice(0, i);
  }
  return [];
}
function material(b, s) { let v = 0; for (const p of b) if (p && type(p) !== K) v += side(p) === s ? VAL[type(p)] : -VAL[type(p)]; return v; }
function find(b, piece) { const o = []; for (let i = 0; i < b.length; i++) if (b[i] === piece) o.push(i); return o; }
const dist = (a, c) => Math.max(Math.abs(file(a) - file(c)), Math.abs(rank(a) - rank(c)));
const rel = (s, me) => (me > 0 ? rank(s) : RANKS - 1 - rank(s));   /* rank counted from me's own side */

/* ---------- engine helpers ---------- */
function analyse(pos, depth, lines) { return deep.think(pos, { depth: depth, multiPV: lines || 1 }); }
const isMate = l => !!l && l.mate != null && l.mate > 0;

/* is the best move the only good one? returns the kind of puzzle, or null */
function onlyMove(r, legal, before) {
  const a = r.lines[0], c = r.lines[1];
  if (!a || (legal > 1 && !c)) return null;
  if (isMate(a)) return (!isMate(c) || a.mate === 1) ? 'mate' : null;
  if (a.score >= 220 && c && a.score - c.score >= 180 && before <= 150) return 'win';
  if (before <= -300 && a.score >= -50 && a.score <= 120 && c && c.score <= -250) return 'equal';
  return null;
}

/* ---------- the solution line ---------- */
function solve(pos, kind, first) {
  const me = pos.turn, start = material(pos.board, me), moves = [first];
  let made = 0;
  pos.make(first); made++;
  let mated = false;
  for (;;) {
    let st = pos.status();
    if (st.over) { mated = st.reason === 'checkmate'; break; }
    if (moves.length >= 11) break;
    const rep = analyse(pos, VD, 1);
    if (!rep.lines.length) break;
    pos.make(rep.lines[0].move); made++;
    st = pos.status();
    if (st.over) { pos.unmake(); made--; break; }
    const n = analyse(pos, VD, 2), a = n.lines[0], c = n.lines[1];
    let ok = false;
    if (kind === 'mate') ok = isMate(a) && (!isMate(c) || a.mate === 1);
    else if (a) {
      const gained = material(pos.board, me) - start;
      const only = st.moves.length === 1 || (c && a.score - c.score >= 150);
      const forcing = pos.board[C.mTo(a.move)] !== 0 || C.mPromo(a.move) || (function () { pos.make(a.move); const y = pos.inCheck(); pos.unmake(); return y; })();
      if (kind === 'win') ok = a.score >= 220 && only && (gained < 2 || !!forcing) && !(gained >= 2 && !forcing);
      else ok = a.score >= -50 && a.score <= 120 && only && !!forcing;
    }
    if (!ok) { pos.unmake(); made--; break; }
    moves.push(rep.lines[0].move, a.move);
    pos.make(a.move); made++;
  }
  let end = 0;
  if (kind === 'win' && !mated) {
    const rep = analyse(pos, VD, 1);
    end = rep.lines.length ? -rep.lines[0].score : 0;
  }
  while (made--) pos.unmake();
  if (kind === 'mate' && !mated) return null;
  if (kind === 'win' && !mated && end < 200) return null;
  return { moves: moves, mated: mated, end: end };
}

/* ---------- themes ---------- */
function replay(f, moves) {
  const pos = C.fromFEN(f), steps = [];
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k], before = Array.from(pos.board), from = C.mFrom(m), to = C.mTo(m);
    const ep = C.mFlag(m) === 2;
    const cap = ep ? P : type(before[to]);
    const piece = type(before[from]);
    pos.make(m);
    steps.push({ m: m, from: from, to: to, piece: piece, cap: cap, promo: C.mPromo(m), ep: ep, castle: C.mFlag(m) === 3, before: before, after: Array.from(pos.board), check: pos.inCheck(), legalAfter: pos.legalMoves().length });
  }
  return { pos: pos, steps: steps };
}

function matePatterns(b, me, last, t) {
  const them = -me, king = find(b, K * them)[0], checkers = attackers(b, king, me);
  const around = C.KING_T[king], own = s => side(b[s]) === them;
  const kf = file(king), kr = rank(king), back = rel(king, them) === 0, edgeFile = kf === 0 || kf === 3, endRank = kr === 0 || kr === 7;
  const corner = edgeFile && endRank;
  const ck = checkers[0], ct = type(b[ck]);
  const orth = s => file(s) === kf || rank(s) === kr;
  const guards = s => attackers(b, s, me);
  if (back && checkers.some(c => rank(c) === kr)) {
    const fr = around.filter(s => rank(s) !== kr);
    if (fr.every(s => own(s) && !guards(s).length)) t.add('backRankMate');
  }
  if (ct === N && around.every(own)) t.add('smotheredMate');
  if (ct === R && dist(ck, king) === 1 && orth(ck)) {
    const prot = guards(ck);
    const knights = prot.filter(s => type(b[s]) === N);
    if (corner && knights.some(s => Math.abs(rank(s) - kr) === 2 && Math.abs(file(s) - kf) === 2)) t.add('arabianMate');
    if (knights.some(s => dist(s, king) === 1 && guards(s).some(x => type(b[x]) === P))) t.add('hookMate');
    if (!corner && (edgeFile || endRank) && prot.length && find(b, N * me).some(n => attacksOf(b, n).some(s => around.indexOf(s) >= 0 && s !== ck))) t.add('vukovicMate');
    if (find(b, Q * me).some(q => dist(q, king) === 2 && (file(q) === file(ck) || rank(q) === rank(ck)) && dist(q, ck) === 2)) t.add('killBoxMate');
  }
  if ((ct === R || ct === Q) && edgeFile && !endRank && file(ck) === kf) {
    const inward = kf === 0 ? 1 : -1;
    if (side(b[king + inward]) === them && b[king + 3 * inward] === N * me) t.add('anastasiaMate');
  }
  if ((ct === R || ct === Q) && dist(ck, king) >= 2 && (rank(ck) === kr || file(ck) === kf)) {
    const flank = around.filter(s => (file(ck) === kf ? rank(s) === kr : file(s) === kf));
    if (flank.length === 2 && flank.every(own)) t.add('epauletteMate');
  }
  if (ct === Q && dist(ck, king) === 1 && !orth(ck) && !edgeFile && !endRank) {
    const open = around.filter(s => s !== ck && attacksOf(b, ck).indexOf(s) < 0);
    if (open.length && open.every(own)) t.add('dovetailMate');
  }
  if (ct === Q && dist(ck, king) === 1 && orth(ck)) {
    const dr = rank(ck) - kr, df = file(ck) - kf;
    const back2 = around.filter(s => (dr ? rank(s) - kr === -dr && file(s) !== kf : file(s) - kf === -df && rank(s) !== kr));
    if (back2.length === 2 && back2.every(own)) t.add('swallowstailMate');
  }
  if (ct === R && back && rank(ck) === kr && guards(ck).some(s => type(b[s]) === B)) t.add('operaMate');
  if (ct === R && file(ck) !== kf && back && dist(ck, king) === 1 && guards(ck).some(s => type(b[s]) === B)) t.add('pillsburysMate');
  if (ct === B && find(b, R * me).some(r => Math.abs(file(r) - kf) === 1 && around.some(s => file(s) === file(r) && attacksOf(b, r).indexOf(s) >= 0))) t.add('morphysMate');
  if (ct === N && corner && find(b, R * me).concat(find(b, Q * me)).some(r => Math.abs(file(r) - kf) === 1)) t.add('cornerMate');
  const queens = find(b, Q * me), rooks = find(b, R * me), bishops = find(b, B * me);
  if ((ct === Q || ct === R) && queens.some(q => rooks.some(r => dist(q, king) === 2 && dist(r, king) === 2 && (file(q) === file(r) || rank(q) === rank(r)) && dist(q, r) === 4))) t.add('triangleMate');
  if (ct === B && queens.some(q => around.some(s => attacksOf(b, q).indexOf(s) >= 0))) {
    const boxed = around.filter(s => !own(s));
    if (boxed.every(s => guards(s).every(a => type(b[a]) === B || type(b[a]) === Q))) t.add('balestraMate');
  }
  if (ct === R && rooks.filter(r => rel(r, me) === 6).length >= 2 && rel(king, them) === 0) t.add('blindSwineMate');
  if (bishops.length >= 2) {
    const zone = around.concat([king]).filter(s => guards(s).length);
    if (zone.every(s => guards(s).every(a => type(b[a]) === B))) {
      t.add((file(bishops[0]) < kf) === (file(bishops[1]) > kf) ? 'bodenMate' : 'doubleBishopMate');
    }
  }
}

function tag(rec, kind, line) {
  const R0 = replay(rec.f, line), st = R0.steps, first = st[0], sol = st.slice(1);
  const b0 = first.after, me = side(b0[sol[0].from]), them = -me;
  const mine = sol.filter((_, i) => i % 2 === 0), t = new Set();
  const n = mine.length, last = sol[sol.length - 1];

  t.add(n === 1 ? 'oneMove' : n === 2 ? 'short' : n === 3 ? 'long' : 'veryLong');
  const officers = b0.filter(p => p && type(p) !== P && type(p) !== K).map(type);
  const moveNo = +rec.f.split(' ')[5] || 1;
  if (officers.length <= 2) {
    t.add('endgame');
    const kinds = new Set(officers);
    if (!kinds.size) t.add('pawnEndgame');
    else if (kinds.size === 1 && kinds.has(R)) t.add('rookEndgame');
    else if (kinds.size === 1 && kinds.has(B)) t.add('bishopEndgame');
    else if (kinds.size === 1 && kinds.has(N)) t.add('knightEndgame');
    else if (kinds.size === 1 && kinds.has(Q)) t.add('queenEndgame');
    else if (kinds.size === 2 && kinds.has(Q) && kinds.has(R)) t.add('queenRookEndgame');
  } else if (moveNo <= 8 && officers.length >= 6) t.add('opening');
  else t.add('middlegame');

  if (R0.pos.status().reason === 'checkmate') {
    t.add('mate'); t.add('mateIn' + Math.min(5, n));
    matePatterns(last.after, me, last, t);
  } else if (kind === 'equal') t.add('equality');

  for (let i = 0; i < sol.length; i += 2) {
    const s = sol[i], prevOp = st[i], isLast = i === sol.length - 1;
    const prevMine = i >= 2 ? sol[i - 2] : null, nextOp = sol[i + 1], nextMine = sol[i + 2];
    const eking = find(s.after, K * them)[0];
    if (s.castle) t.add('castling');
    if (s.ep) t.add('enPassant');
    if (s.promo) { t.add('promotion'); if (s.promo !== Q) t.add('underPromotion'); }
    if (s.promo || (s.piece === P && rel(s.to, me) >= 5)) t.add('advancedPawn');
    if (s.check) {
      const ch = attackers(s.after, eking, me);
      if (ch.length > 1) t.add('doubleCheck');
      if (ch.some(c => c !== s.to)) { t.add('discoveredCheck'); t.add('discoveredAttack'); }
    }
    /* fork */
    if (!isLast && !inBadSpot(s.after, s.to)) {
      const targets = attacksOf(s.after, s.to).filter(x => {
        const p = s.after[x];
        if (side(p) !== them || type(p) === P) return false;
        return type(p) === K || VAL[type(p)] > VAL[type(s.after[s.to])] || !attackers(s.after, x, them).length;
      });
      if (targets.length >= 2) t.add('fork');
    }
    /* pin: our line piece leaves an enemy piece that cannot step off without giving up something bigger behind it */
    for (let a = 0; a < s.after.length; a++) {
      const p = s.after[a], tp = type(p);
      if (side(p) !== me || (tp !== B && tp !== R && tp !== Q)) continue;
      for (let k = tp === B ? 4 : 0; k < (tp === R ? 4 : 8); k++) {
        const on = C.RAYS[a][k].filter(x => s.after[x]).slice(0, 2);
        if (on.length < 2 || side(s.after[on[0]]) !== them || side(s.after[on[1]]) !== them) continue;
        const v = VAL[type(s.after[on[0]])], w = VAL[type(s.after[on[1]])];
        if (w !== 99 && w <= v) continue;
        if ((a === s.to && type(s.after[on[0]]) !== P && !inBadSpot(s.after, a)) || (nextMine && nextMine.to === on[0])) t.add('pin');
      }
    }
    /* attacking f2 or f7 (the f file is stored as b) */
    if (s.cap && file(s.to) === 1 && rel(s.to, me) === 6 && find(s.after, K * them).some(x => file(x) === 0 && rel(x, them) === 0)) t.add('attackingF2F7');
    /* clearance, attraction */
    if (prevMine) {
      const slider = s.piece === B || s.piece === R || s.piece === Q;
      if (!s.cap && slider && prevMine.to !== s.from && prevMine.to !== s.to && !prevOp.check && (prevMine.from === s.to || between(s.from, s.to).indexOf(prevMine.from) >= 0) && (!prevMine.cap || inBadSpot(prevMine.after, prevMine.to))) t.add('clearance');
    }
    if (nextOp && nextMine && nextOp.to === s.to && (nextOp.piece === K || nextOp.piece === Q || nextOp.piece === R)) {
      if (attackers(nextMine.after, s.to, me).indexOf(nextMine.to) >= 0 && (nextOp.piece === K || (sol[i + 4] && sol[i + 4].to === s.to))) t.add('attraction');
    }
    if (prevMine) {
      /* deflection: the reply pulled a defender away from the square now used */
      if ((s.cap || s.promo) && !(s.cap && VAL[s.cap] > VAL[s.piece]) && s.to !== prevOp.to && s.to !== prevMine.to && (prevOp.to === prevMine.to || prevMine.check) &&
          (!prevMine.cap || VAL[prevMine.cap] < VAL[prevMine.piece]) &&
          attacksOf(prevMine.after, prevOp.from).indexOf(s.to) >= 0 && attacksOf(prevOp.after, prevOp.to).indexOf(s.to) < 0) t.add('deflection');
      /* capturing the defender */
      if (s.cap && prevMine.cap && s.to !== prevMine.to && prevOp.to === prevMine.to && attacksOf(prevMine.before, prevMine.to).indexOf(s.to) >= 0) t.add('capturingDefender');
      /* discovered attack by a capture through the square just left */
      if (s.cap && prevOp.to !== s.to && between(s.from, s.to).indexOf(prevMine.from) >= 0 && s.to !== prevMine.to && s.from !== prevMine.to && !prevMine.castle) t.add('discoveredAttack');
      /* skewer */
      if (s.cap && (s.piece === B || s.piece === R || s.piece === Q) && prevOp.to !== s.to && between(s.from, s.to).indexOf(prevOp.from) >= 0 && VAL[prevOp.piece] > VAL[s.cap] && inBadSpot(prevOp.after, s.to)) t.add('skewer');
      /* interference: our last move stands between the defender and what it defended */
      if (s.cap && s.to !== prevOp.to) {
        const d = attackers(prevMine.before, s.to, them)[0];
        if (d !== undefined && [B, R, Q].indexOf(type(prevMine.before[d])) >= 0 && between(s.to, d).indexOf(prevMine.to) >= 0) t.add('interference');
      }
      /* zwischenzug */
      if (s.cap && prevMine.to !== s.to && attackers(prevMine.after, s.to, them).indexOf(prevOp.from) < 0) {
        const older = st[i - 2];
        if (older && older.cap && older.to === s.to) t.add('intermezzo');
      }
      /* x-ray */
      if (s.cap && prevOp.to === s.to && prevOp.piece !== K && prevMine.to === prevOp.to && between(s.from, s.to).indexOf(prevOp.from) >= 0) t.add('xRayAttack');
      /* trapped piece */
      if (s.cap && s.cap !== P) {
        const sq = prevOp.to === s.to ? prevOp.from : s.to, bb = prevMine.after;
        if (side(bb[sq]) === them && type(bb[sq]) !== P && type(bb[sq]) !== K && !prevMine.check && inBadSpot(bb, sq)) {
          const escapes = attacksOf(bb, sq).filter(x => side(bb[x]) !== them).some(x => {
            const c = bb.slice(), v = c[x] ? VAL[type(c[x])] : 0;
            c[x] = c[sq]; c[sq] = 0;
            return v >= VAL[type(c[x])] || !inBadSpot(c, x);
          });
          if (!escapes) t.add('trappedPiece');
        }
      }
    }
    /* quiet move */
    if (!isLast && !s.check && !s.cap && !s.promo && !prevOp.check && s.piece !== K && !(s.piece === P && rel(s.to, me) >= 5) &&
        !attacksOf(s.after, s.to).some(x => side(s.after[x]) === them && VAL[type(s.after[x])] > VAL[s.piece])) t.add('quietMove');
  }

  /* hanging piece */
  const s0 = sol[0];
  if (s0.cap && s0.cap !== P && !t.has('mate') && !attackers(s0.before, s0.to, them).length && !(first.to === s0.to && first.cap && VAL[first.cap] >= VAL[s0.cap])) t.add('hangingPiece');
  /* defence */
  if (!last.check && !last.cap && !last.promo && !st[st.length - 2].check && !t.has('mate') && kind === 'equal') t.add('defensiveMove');
  /* sacrifice */
  const start = material(b0, me);
  for (let i = 2; i < sol.length; i += 2) {
    if (material(sol[i].after, me) - start <= -2 && !mine.some(x => x.promo)) { t.add('sacrifice'); break; }
  }
  if (!t.has('sacrifice') && t.has('mate') && n >= 2 && material(last.after, me) - start <= -2) t.add('sacrifice');
  /* the king: exposed, and castled */
  const ek = find(b0, K * them)[0];
  const shield = C.KING_T[ek].filter(x => rel(x, them) >= rel(ek, them));
  if (rel(ek, them) >= 2 && !t.has('endgame') && !shield.some(x => b0[x] === P * them) && mine.slice(1).some(x => x.check)) t.add('exposedKing');
  if (file(ek) >= 2 && rel(ek, them) === 0 && b0.filter(Boolean).length >= 10 && mine.some(x => x.check)) {
    let score = 0;
    for (const x of mine) { if (x.check) score++; if (x.cap && dist(x.to, find(b0, K * them)[0]) <= 3) score++; }
    if (score >= 2) t.add('kingsideAttack');
  }
  return t;
}

/* zugzwang: after a quiet move the other side would rather pass */
function zugzwang(f, line, t) {
  const pos = C.fromFEN(f);
  for (let k = 0; k < line.length; k++) {
    const m = line[k], quiet = !pos.board[C.mTo(m)];
    pos.make(m);
    if (k % 2 === 1 && quiet && t.has('endgame') && !pos.inCheck()) {
      const real = analyse(pos, AD, 1).lines[0];
      if (!real) continue;
      const parts = pos.toFEN().split(' ');
      parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
      const passed = C.fromFEN(parts.join(' '));
      if (passed.inCheck()) continue;
      const other = analyse(passed, AD, 1).lines[0];
      if (other && -other.score - real.score >= 250) { t.add('zugzwang'); return; }
    }
  }
}

/* how hard is it: length, how deep the engine must look, and what the first move looks like */
function rating(f, line, t, legal) {
  const pos = C.fromFEN(f);
  pos.make(line[0]);
  let need = VD;
  deep.newGame();
  for (let d = 1; d <= AD; d++) {
    const l = analyse(pos, d, 1).lines[0];
    if (l && l.move === line[1]) { if (need > d) need = d; } else need = VD;
  }
  const n = line.length >> 1;
  let r = 620 + 320 * (n - 1) + 165 * (need - 1) + Math.max(0, legal - 8) * 16;
  if (t.has('hangingPiece')) r -= 200;
  if (t.has('quietMove')) r += 260;
  if (t.has('sacrifice')) r += 220;
  if (t.has('underPromotion')) r += 180;
  if (t.has('zugzwang')) r += 250;
  if (t.has('defensiveMove') || t.has('equality')) r += 150;
  if (t.has('endgame') && n > 1) r += 60;
  const h = crypto.createHash('md5').update(f + line.join(',')).digest();
  r += (h[0] % 101) - 50;
  return Math.max(400, Math.min(2900, Math.round(r)));
}

/* ---------- self-play ---------- */
const seen = new Set();
const out = fs.openSync(OUT, 'a');
const stopAt = Date.now() + SECONDS * 1000;
let games = 0, found = 0;

/* a last, deeper look: every solver move must still be the best and clearly the only one */
function confirmed(f, line, kind) {
  const pos = C.fromFEN(f);
  pos.make(line[0]);
  deep.newGame();
  for (let k = 1; k < line.length; k++) {
    if (k % 2 === 1) {
      const l = analyse(pos, VD + 2, 2).lines, a = l[0], c = l[1];
      if (!a) return false;
      if (isMate(a) && a.mate === 1) { pos.make(line[k]); if (pos.status().reason !== 'checkmate') return false; continue; }
      if (a.move !== line[k]) return false;
      if (c) {
        if (kind === 'mate') { if (isMate(c)) return false; }
        else if (a.score - c.score < 130) return false;
        if (kind === 'equal' && (c.score > -250 || a.score < -60)) return false;
      }
    }
    pos.make(line[k]);
  }
  return true;
}

/* the position after the opponent's move; returns true when it gave a puzzle */
function consider(pos, prevFEN, prevBest, oppMove, res, opening) {
  const legal = pos.legalMoves();
  if (legal.length < 2) return false;
  const before = -prevBest.score;
  if (isMate(res.lines[0])) { if (prevBest.mate != null && prevBest.mate < 0) return false; } else if (prevBest.mate != null) return false;
  if (!onlyMove(res, legal.length, before)) return false;
  const key = pos.toFEN().split(' ').slice(0, 4).join(' ');
  if (seen.has(key)) return false;
  seen.add(key);
  deep.newGame();
  const sure = analyse(pos, VD, 2);
  const kind = onlyMove(sure, legal.length, before);
  if (!kind) return false;
  const s = solve(pos, kind, sure.lines[0].move);
  if (!s) return false;
  const line = [oppMove].concat(s.moves);
  const rec = { i: '', f: prevFEN, m: line.map(C.uci).join(' '), r: 0, t: '' };
  const t = tag(rec, kind, line);
  /* a single capture of a loose piece is very common: keep only a few of them */
  if (t.has('oneMove') && !t.has('mate') && !t.has('promotion') && !t.has('enPassant') &&
      rnd() > (t.has('hangingPiece') ? 0.08 : 0.45)) return false;
  if (!confirmed(prevFEN, line, kind)) return false;
  zugzwang(prevFEN, line, t);
  if (!t.has('mate') && !t.has('equality')) t.add(s.end >= 600 || s.mated ? 'crushing' : 'advantage');
  rec.r = rating(prevFEN, line, t, legal.length);
  rec.t = Array.from(t).sort().join(' ');
  rec.i = 'h' + crypto.createHash('sha1').update(key + rec.m).digest('base64url').slice(0, 9);
  if (opening && (+prevFEN.split(' ')[5] || 1) <= 12) rec.o = opening;
  fs.writeSync(out, JSON.stringify(rec) + '\n');
  found++;
  return true;
}

function promising(r, before) {
  const a = r.lines[0], c = r.lines[1];
  if (!a || !c) return false;
  if (isMate(a)) return true;
  if (a.score >= 150 && a.score - c.score >= 130 && before <= 200) return true;
  return before <= -250 && a.score >= -80 && c.score <= -200;
}

/* from one position of a game, look at what every other move of the side to move would have allowed */
function explore(pos, best, opening) {
  const prevFEN = pos.toFEN(), list = pos.legalMoves();
  for (let i = list.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, x = list[i]; list[i] = list[j]; list[j] = x; }
  let made = 0;
  for (const m of list) {
    if (m === best.move || made >= 1 || Date.now() >= stopAt) continue;
    pos.make(m);
    /* a shallow look first; now and then go straight to the full search, which sees the quiet and sacrificing ideas */
    if (!pos.status().over && (rnd() < 0.1 || promising(analyse(pos, 4, 2), -best.score))) {
      const res = analyse(pos, AD, 2);
      if (res.lines.length && consider(pos, prevFEN, best, m, res, opening)) made++;
    }
    pos.unmake();
  }
}

while (Date.now() < stopAt) {
  const pos = C.fromFEN(HC.HALF_CFG.startFEN), names = [];
  deep.newGame();
  for (let k = 0; k < 2; k++) {
    const l = pos.legalMoves(), m = l[(rnd() * l.length) | 0];
    names.push(pos.san(m).replace(/[+#]/g, ''));
    pos.make(m);
  }
  const opening = names.join('_').replace(/[^A-Za-z0-9_-]/g, '');
  let decided = 0;
  const messy = 0.5 + rnd();   /* some games are sloppier than others */
  for (let ply = 2; ply < 110 && Date.now() < stopAt; ply++) {
    if (pos.status().over || pos.repetitions() >= 3) break;
    const res = analyse(pos, AD, 2);
    if (!res.lines.length) break;
    const legal = pos.legalMoves(), x = rnd();
    let m = res.lines[0].move;
    if (x < 0.07 * messy) m = legal[(rnd() * legal.length) | 0];
    else if (x < 0.30 * messy) m = deep.chooseMove(pos, rnd() < 0.5 ? 2 : 3);
    else if (x < 0.42 * messy && res.lines[1]) m = res.lines[1].move;
    explore(pos, res.lines[0], opening);
    decided = Math.abs(res.lines[0].score) > 1100 && !isMate(res.lines[0]) ? decided + 1 : 0;
    if (decided >= 8) break;
    pos.make(m);
  }
  games++;
}
fs.closeSync(out);
console.log('games ' + games + ', puzzles ' + found);
