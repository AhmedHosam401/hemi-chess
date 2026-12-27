// one-off: remove the five leftover test accounts from the game, keeping a hidden copy under halfchess_trash (not readable by anyone)
import { createSign } from 'node:crypto';
const DB = process.env.DB_URL || 'https://hemi-chess-default-rtdb.europe-west1.firebasedatabase.app';
const DROP = new Set(['demo-ahmed', 'demo-empty', 'demo1', 'empty-1796917838682', 'k1']);
const KEEP = new Set(['ahmed_hosam', 'atmaca', 'atmaca2', 'mahmoud436', 'rago']);
const sa = JSON.parse(process.env.SA_JSON);
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email', aud: sa.token_uri, iat: now, exp: now + 600 });
const jwt = head + '.' + createSign('RSA-SHA256').update(head).sign(sa.private_key, 'base64url');
const tok = await (await fetch(sa.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) })).json();
if (!tok.access_token) throw new Error('no access token');
const call = async (path, opt) => { const r = await fetch(DB + path + '.json', { ...opt, headers: { authorization: 'Bearer ' + tok.access_token } }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); };
const tree = (await call('/halfchess')) || {};
const hits = [];                                            // [path, value]
const SKIP = new Set(['rooms', 'duo', 'quad', 'cc', 'race', 'queue', 'mq', 'tour']);   // games and rooms are left as they are
(function walk(node, path, depth) {
  for (const [k, v] of Object.entries(node)) {
    if (depth === 0 && SKIP.has(k)) continue;
    const p = path + '/' + k;
    if (depth > 0 && DROP.has(k)) { hits.push([p, v]); continue; }
    if (path === 'halfchess/uids' && DROP.has(v)) { hits.push([p, v]); continue; }
    if (v && typeof v === 'object' && depth < 3) walk(v, p, depth + 1);
  }
})(tree, 'halfchess', 0);
const stamp = new Date().toISOString().slice(0, 10), upd = {};
for (const [p, v] of hits) { upd[p] = null; upd['halfchess_trash/' + stamp + '/' + p] = v; }
if (hits.length) await call('/', { method: 'PATCH', body: JSON.stringify(upd) });
const notice = m => console.log('::notice::' + m);      // readable through the checks API
notice('removed ' + hits.length + ' entries: ' + hits.map(([p]) => p.replace(/^halfchess\/uids\/.*/, 'halfchess/uids/*')).join(' '));
const after = (await call('/halfchess/rank/blitz')) || {};
const users = Object.keys((await call('/halfchess/users')) || {});
notice('blitz board: ' + Object.keys(after).sort().join(', ') + ' | account records: ' + users.length + ' | records outside the five: ' + (users.filter(u => !KEEP.has(u)).join(', ') || 'none'));
