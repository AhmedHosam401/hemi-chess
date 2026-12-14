/* make a record for the 8x8 alliance room: n plies, captures preferred */
const fs = require('fs');
const html = fs.readFileSync('/home/claude/work/dist/index.html', 'utf8');
const m = html.match(/<script type="text\/plain" id="src-quad">([\s\S]*?)<\/script>/);
const X = new Function('self', m[1] + '\nreturn self;')({});
const V = X.HCQ.variants.t, g = new V.Game();
let seed = +(process.argv[3] || 7); const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const N = +(process.argv[2] || 40), toks = [];
while (toks.length < N && !g.result) {
  const ms = g.pos.legal(g.turn); if (!ms.length) break;
  const caps = ms.filter(mm => g.pos.board[V.mTo(mm)]);
  const pick = (caps.length && rnd() < .5 ? caps : ms)[Math.floor(rnd() * (caps.length && rnd() < .5 ? caps.length : ms.length))] || ms[0];
  const u = V.uci(pick); if (!g.play(u)) break; toks.push(u);
}
console.log(JSON.stringify({ mv: toks.join(' '), n: toks.length, caps: g.meta.filter(x => x.cap).length }));
