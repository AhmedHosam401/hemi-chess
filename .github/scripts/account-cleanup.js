/* Temporary account cleanup for the Realtime Database (see .github/workflows/account-cleanup.yml).
   Never prints salt / hash / iter of any account. */
const { GoogleAuth } = require('google-auth-library');
const DB = 'https://hemi-chess-default-rtdb.europe-west1.firebasedatabase.app';
const SKIP = new Set(['rooms', 'duo', 'quad', 'cc', 'mq', 'queue']);          /* live games and queues: not account data */
let tok = null;

async function auth() {
  const a = new GoogleAuth({ credentials: JSON.parse(process.env.SA_JSON), scopes: ['https://www.googleapis.com/auth/firebase.database', 'https://www.googleapis.com/auth/userinfo.email'] });
  tok = await a.getAccessToken();
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
async function call(method, path, qs) {
  const r = await fetch(DB + '/' + enc(path) + '.json' + (qs ? '?' + qs : ''), { method, headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error(method + ' ' + path + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
const shallow = p => call('GET', p, 'shallow=true');
const get = p => call('GET', p);
const isObj = v => v && typeof v === 'object';
const show = k => [...k].map(c => (c.charCodeAt(0) > 126 || c.charCodeAt(0) < 33) ? 'U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') : c).join('');

/* every place (depth <= 2 under halfchess/<node>) where the key sits as a child, e.g. users/<k>, rank/<tc>/<k>, friends/<owner>/<k>, archive/<k> */
async function scan(k) {
  const hits = [], top = await shallow('halfchess');
  for (const n of Object.keys(top || {})) {
    if (SKIP.has(n)) continue;
    const l1 = await shallow('halfchess/' + n);
    if (!isObj(l1)) continue;
    if (k in l1) hits.push('halfchess/' + n + '/' + k);
    for (const c of Object.keys(l1)) {
      if (c === k) continue;
      const l2 = await shallow('halfchess/' + n + '/' + c);
      if (isObj(l2) && k in l2) hits.push('halfchess/' + n + '/' + c + '/' + k);
    }
  }
  return hits;
}
async function games(hits) {
  let g = 0;
  for (const h of hits) {
    if (!/\/(rank|rankf|duorank|duorankf|quadrank|hbrank|hbrankf|ccrank|ccrankh|ccrank4|ccrank4h)\//.test(h)) continue;
    const row = await get(h); if (row && typeof row.g === 'number') g += row.g;
  }
  return g;
}
async function list() {
  const users = await shallow('halfchess/users'), keys = Object.keys(users || {}).sort();
  console.log('accounts:', keys.length);
  for (const k of keys) {
    const name = await get('halfchess/users/' + k + '/name'), created = await get('halfchess/users/' + k + '/created');
    const st = await get('halfchess/users/' + k + '/stats'), av = await get('halfchess/avatars/' + k);
    const hits = await scan(k), g = await games(hits);
    console.log('---');
    console.log('key     :', JSON.stringify(k), k === show(k) ? '' : '(' + show(k) + ')');
    console.log('name    :', JSON.stringify(name), name === show(name) ? '' : '(' + show(name) + ')');
    console.log('created :', created ? new Date(created).toISOString() : '-');
    console.log('picture :', typeof av === 'string' ? 'yes (' + av.length + ' chars)' : 'no');
    console.log('games   : rated rows total g =', g, '| account stats w/l/d =', st ? [st.w || 0, st.l || 0, st.d || 0].join('/') : '-');
    console.log('places  :', hits.length, hits.map(h => h.replace('halfchess/', '')).join(', '));
  }
}
/* keys that sit in a per-player node but have no account record: prints node, key, the name stored in the row and its games */
async function orphans() {
  const users = Object.keys(await shallow('halfchess/users') || {}), known = new Set(users), top = await shallow('halfchess'), found = {};
  const note = (path, k, row) => { (found[k] = found[k] || []).push(path.replace('halfchess/', '') + (row && typeof row === 'object' && row.n ? ' n=' + JSON.stringify(row.n) + ' r=' + row.r + ' g=' + row.g : typeof row === 'string' ? ' (text ' + row.length + ')' : '')); };
  for (const n of Object.keys(top || {})) {
    if (SKIP.has(n) || n === 'users') continue;
    const l1 = await shallow('halfchess/' + n); if (!isObj(l1)) continue;
    for (const c of Object.keys(l1)) {
      const l2 = await shallow('halfchess/' + n + '/' + c);
      if (isObj(l2) && /^(rank|rankf|quadrank)$/.test(n)) { for (const k of Object.keys(l2)) if (!known.has(k)) note('halfchess/' + n + '/' + c + '/' + k, k, await get('halfchess/' + n + '/' + c + '/' + k)); }
      else if (!known.has(c) && !/^(rank|rankf|quadrank)$/.test(n)) note('halfchess/' + n + '/' + c, c, isObj(l2) ? await get('halfchess/' + n + '/' + c) : l2);
    }
  }
  const ks = Object.keys(found); console.log('keys without an account:', ks.length);
  for (const k of ks) { console.log('---'); console.log('key:', JSON.stringify(k), k === show(k) ? '' : '(' + show(k) + ')'); found[k].forEach(x => console.log('  ', x.slice(0, 160))); }
}
async function del() {
  let k = process.env.KEY || '';
  if (k.startsWith('"')) k = JSON.parse(k);
  if (!k) throw new Error('no key given');
  let name = await get('halfchess/users/' + k + '/name'), hits = await scan(k);
  if (name == null) {                                           /* no account record: leftover rows only; the name comes from a ranking row */
    for (const h of hits) { const row = await get(h); if (row && typeof row === 'object' && row.n) { name = row.n; break; } }
    if (name == null) throw new Error('nothing found for this key');
    console.log('note: there is no account record for this key, only leftover rows');
  }
  const expect = process.env.EXPECT || '';
  if (!expect || name !== expect) throw new Error('the name is ' + JSON.stringify(name) + ' but expect_name is ' + JSON.stringify(expect));
  const g = await games(hits), st = await get('halfchess/users/' + k + '/stats'), played = (st ? (st.w || 0) + (st.l || 0) + (st.d || 0) : 0);
  console.log('target  :', JSON.stringify(k), JSON.stringify(name), '| rated games', g, '| stats games', played);
  console.log('places  :\n  ' + hits.join('\n  '));
  if ((g > 0 || played > 0) && process.env.FORCE !== 'yes') throw new Error('this account has games; run again with force = yes if you really want it deleted');
  const legit = await shallow('halfchess/users');
  console.log('other accounts kept:', Object.keys(legit).filter(x => x !== k).map(JSON.stringify).join(', '));
  for (const h of hits) { await call('DELETE', h); console.log('deleted', h); }
  const left = await scan(k), gone = await get('halfchess/users/' + k);
  console.log('left after delete:', left.length, left.join(', '), '| account record:', gone == null ? 'gone' : 'STILL THERE');
  if (left.length || gone != null) throw new Error('something is left');
  console.log('DONE');
}
(async () => {
  await auth();
  if (process.env.MODE === 'delete') await del(); else if (process.env.MODE === 'orphans') await orphans(); else await list();
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
