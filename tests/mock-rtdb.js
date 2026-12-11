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
  /* stand-in for the sign-in service (email + password, tokens) */
  const authUsers = new Map(), authSeen = []; let authN = 0;
  function authCall(path, body, res) {
    res.setHeader('Content-Type', 'application/json');
    const fail = (m, st) => { res.statusCode = st || 400; res.end(JSON.stringify({ error: { message: m } })); };
    const tokens = uid => ({ idToken: 'idt-' + uid + '-' + (++authN), refreshToken: 'rt-' + uid, localId: uid, expiresIn: '3600' });
    if (path.endsWith('accounts:signUp') || path.endsWith('accounts:signInWithPassword')) {
      const j = JSON.parse(body || '{}'), e = j.email, up = path.endsWith('signUp');
      if (up) { if (authUsers.has(e)) return fail('EMAIL_EXISTS'); if (String(j.password || '').length < 6) return fail('WEAK_PASSWORD'); const uid = 'U' + (authUsers.size + 1) + Math.random().toString(36).slice(2, 8); authUsers.set(e, { pw: j.password, uid }); return res.end(JSON.stringify(tokens(uid))); }
      const a = authUsers.get(e); if (!a || a.pw !== j.password) return fail('INVALID_LOGIN_CREDENTIALS');
      return res.end(JSON.stringify(tokens(a.uid)));
    }
    if (path.endsWith('/token')) {
      const q = new URLSearchParams(body), rt = q.get('refresh_token') || '', uid = rt.replace(/^rt-/, '');
      if (![...authUsers.values()].some(x => x.uid === uid)) return fail('INVALID_REFRESH_TOKEN');
      return res.end(JSON.stringify({ id_token: 'idt-' + uid + '-' + (++authN), refresh_token: rt, expires_in: '3600', user_id: uid }));
    }
    fail('NOT_FOUND', 404);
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
      if (path.startsWith('__auth/')) return authCall(path, body, res);
      authSeen.push({ method: req.method, path, auth: u.searchParams.get('auth') });
      const j = body ? JSON.parse(body) : undefined;
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET') { res.end(JSON.stringify(get(path))); return; }
      if (req.method === 'PUT') put(path, j);
      else if (req.method === 'PATCH') { for (const k of Object.keys(j || {})) put(path + '/' + k, j[k]); }
      else if (req.method === 'DELETE') put(path, null);
      notify(path); res.end(JSON.stringify(j === undefined ? null : j));
    });
  });
  return new Promise(r => srv.listen(port, () => r({ srv, authUsers, authSeen, get, put: (p, v) => { put(p, v); notify(p); }, close: () => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } })));
}
module.exports = { create };
