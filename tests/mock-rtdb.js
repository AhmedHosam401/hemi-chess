/* a tiny in-memory stand-in for the Firebase Realtime Database REST + streaming API (enough for the game's rooms) */
const http = require('http');
function create(port, seed) {
  let db = seed || {}; const watchers = [];
  const parts = p => p.split('/').filter(Boolean);
  function get(path) { let o = db; for (const k of parts(path)) { if (o == null || typeof o !== 'object') return null; o = o[k]; } return o === undefined ? null : o; }
  function sv(v) { if (v && typeof v === 'object') { if (v['.sv'] === 'timestamp') return Date.now(); for (const k of Object.keys(v)) v[k] = sv(v[k]); } return v; }
  function put(path, val) {
    val = sv(val); const ps = parts(path);
    if (!ps.length) { db = val || {}; return; }
    let o = db; for (let i = 0; i < ps.length - 1; i++) { if (o[ps[i]] == null || typeof o[ps[i]] !== 'object') o[ps[i]] = {}; o = o[ps[i]]; }
    if (val === null) delete o[ps[ps.length - 1]]; else o[ps[ps.length - 1]] = val;
  }
  function notify(path) {
    for (const w of watchers) { if (path.startsWith(w.path) || w.path.startsWith(path)) { w.res.write('event: put\ndata: ' + JSON.stringify({ path: '/', data: get(w.path) }) + '\n\n'); } }
  }
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); const path = decodeURIComponent(u.pathname).replace(/^\//, '').replace(/\.json$/, '');
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,PATCH,DELETE,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if ((req.headers.accept || '').includes('text/event-stream')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('event: put\ndata: ' + JSON.stringify({ path: '/', data: get(path) }) + '\n\n');
      const w = { path, res }; watchers.push(w); req.on('close', () => { const i = watchers.indexOf(w); if (i >= 0) watchers.splice(i, 1); }); return;
    }
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      const j = body ? JSON.parse(body) : undefined;
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET') { res.end(JSON.stringify(get(path))); return; }
      if (req.method === 'PUT') put(path, j);
      else if (req.method === 'PATCH') { for (const k of Object.keys(j || {})) put(path + '/' + k, j[k]); }
      else if (req.method === 'DELETE') put(path, null);
      notify(path); res.end(JSON.stringify(j === undefined ? null : j));
    });
  });
  return new Promise(r => srv.listen(port, () => r({ srv, get, put: (p, v) => { put(p, v); notify(p); }, close: () => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } })));
}
module.exports = { create };
