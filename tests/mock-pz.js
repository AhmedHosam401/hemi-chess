/* a tiny stand-in for the puzzle library */
const http = require('http'), zlib = require('zlib');
const PUZ = [
  { i: 'aaaaa', f: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', m: 'g8f6 h5f7', r: 1100, t: 'fork mateIn1' },
  { i: 'bbbbb', f: '6k1/5ppp/8/8/8/2r5/5PPP/R3R1K1 b - - 0 1', m: 'c3c8 a1a8 c8a8 e1a1', r: 1200, t: 'fork' }
];
const CAT = { bands: [1100], sections: [{ ar: 'الأفكار الرئيسية', themes: ['fork'] }], themes: [{ id: 'fork', ar: 'الشوكة', count: 1000, chunks: { '1100': 1 } }], openings: [] };
module.exports = function (port) {
  return http.createServer((q, r) => {
    const h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, path = q.url.replace('/pz/v1/', '');
    if (path === 'catalog.json') { r.writeHead(200, h); return r.end(JSON.stringify(CAT)); }
    if (path === 't/fork/1100/000.json.gz') { r.writeHead(200, Object.assign({ 'Content-Encoding': 'gzip' }, h)); return r.end(zlib.gzipSync(JSON.stringify(PUZ))); }
    r.writeHead(404, h); r.end();
  }).listen(port);
};
