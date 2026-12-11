/* Temporary sign-in setup (see .github/workflows/auth-setup.yml). Never prints salt / hash / private key. */
const crypto = require('crypto');
const { GoogleAuth } = require('google-auth-library');
const SA = JSON.parse(process.env.SA_JSON);
const PID = SA.project_id;
const DB = 'https://hemi-chess-default-rtdb.europe-west1.firebasedatabase.app';
const MODE = process.env.MODE || 'probe';
let tok = null;

async function auth() {
  const a = new GoogleAuth({ credentials: SA, scopes: ['https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/firebase', 'https://www.googleapis.com/auth/firebase.database', 'https://www.googleapis.com/auth/userinfo.email'] });
  tok = await a.getAccessToken();
}
/* same formula as the app: one fixed email per account key */
const emailFor = k => 'h' + crypto.createHash('sha256').update(Buffer.from(k, 'utf8')).digest('hex').slice(0, 40) + '@hemichess.invalid';
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');

async function http(method, url, body, bearer = true) {
  const r = await fetch(url, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, bearer ? { Authorization: 'Bearer ' + tok, 'X-Goog-User-Project': PID } : {}), body: body == null ? undefined : JSON.stringify(body) });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { }
  return { ok: r.ok, status: r.status, j, txt: txt.slice(0, 300) };
}
const brief = r => r.status + ' ' + ((r.j && r.j.error && (r.j.error.message || r.j.error.status)) || r.txt).toString().replace(/\s+/g, ' ').slice(0, 220);
const IT = 'https://identitytoolkit.googleapis.com';
const dbEnc = p => p.split('/').map(encodeURIComponent).join('/');
async function dbCall(method, path, body) {
  const r = await fetch(DB + '/' + dbEnc(path) + '.json', { method, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body == null ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(method + ' ' + path + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

async function getConfig() { return http('GET', IT + '/admin/v2/projects/' + PID + '/config'); }

/* public web key: first from the registered web apps, then from the key list */
async function findKey(create) {
  let apps = await http('GET', 'https://firebase.googleapis.com/v1beta1/projects/' + PID + '/webApps');
  console.log('web apps list    :', apps.ok ? ((apps.j.apps || []).length + ' app(s)') : brief(apps));
  let list = apps.ok ? (apps.j.apps || []) : [];
  if (apps.ok && !list.length && create) {
    const c = await http('POST', 'https://firebase.googleapis.com/v1beta1/projects/' + PID + '/webApps', { displayName: 'Chess Repo' });
    console.log('web app create   :', c.ok ? 'started' : brief(c));
    for (let i = 0; i < 10 && c.ok; i++) {
      await new Promise(r => setTimeout(r, 3000));
      apps = await http('GET', 'https://firebase.googleapis.com/v1beta1/projects/' + PID + '/webApps'); list = (apps.j && apps.j.apps) || [];
      if (list.length) break;
    }
  }
  for (const a of list) {
    const cfg = await http('GET', 'https://firebase.googleapis.com/v1beta1/projects/' + PID + '/webApps/' + a.appId + '/config');
    if (cfg.ok && cfg.j.apiKey) { console.log('web key (public) :', cfg.j.apiKey, '| authDomain', cfg.j.authDomain); return cfg.j.apiKey; }
    console.log('web app config   :', brief(cfg));
  }
  const keys = await http('GET', 'https://apikeys.googleapis.com/v2/projects/' + PID + '/locations/global/keys');
  console.log('api keys list    :', keys.ok ? ((keys.j.keys || []).length + ' key(s)') : brief(keys));
  if (keys.ok) for (const k of (keys.j.keys || [])) {
    const s = await http('GET', 'https://apikeys.googleapis.com/v2/' + k.name + '/keyString');
    const rs = k.restrictions || {};
    console.log('  key', JSON.stringify(k.displayName), 'browser-restrictions:', JSON.stringify(rs.browserKeyRestrictions || null), 'api-targets:', JSON.stringify((rs.apiTargets || []).map(t => t.service)));
    if (s.ok && s.j.keyString && !(rs.apiTargets && rs.apiTargets.length && !rs.apiTargets.some(t => /identitytoolkit/.test(t.service)))) return s.j.keyString;
  }
  return null;
}

async function probe() {
  console.log('project          :', PID, '| service account:', SA.client_email);
  const c = await getConfig();
  if (!c.ok) console.log('auth config      :', brief(c));
  else {
    const em = c.j.signIn && c.j.signIn.email;
    console.log('auth config      : found | email sign-in enabled =', !!(em && em.enabled), '| password required =', !!(em && em.passwordRequired));
    console.log('sign-up allowed  :', !(c.j.client && c.j.client.permissions && c.j.client.permissions.disabledUserSignup));
  }
  const k = await findKey(false);
  console.log('public web key   :', k ? 'found' : 'NOT found');
  return { cfg: c, key: k };
}

async function enable() {
  const wk = await findKey(true);
  console.log('public web key   :', wk ? 'found' : 'NOT found');
  const p = { cfg: await getConfig() };
  console.log('auth config      :', p.cfg.ok ? 'found' : brief(p.cfg));
  if (!p.cfg.ok) { console.log('RESULT: sign-in is not initialised yet. Needs the console step (Authentication > Get started > Email/Password > Enable).'); return process.exitCode = 2; }
  const em = p.cfg.j.signIn && p.cfg.j.signIn.email;
  if (!(em && em.enabled)) {
    const r = await http('PATCH', IT + '/admin/v2/projects/' + PID + '/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired', { signIn: { email: { enabled: true, passwordRequired: true } } });
    console.log('enable email     :', r.ok ? 'done' : brief(r));
    if (!r.ok) return process.exitCode = 2;
  } else console.log('enable email     : already on');
  const key = await findKey(true);
  console.log('RESULT: email sign-in on; public web key', key ? ('= ' + key) : 'NOT found (needs the console: Project settings > Your apps)');
  if (!key) process.exitCode = 2;
}

async function lookup(emails) { const r = await http('POST', IT + '/v1/projects/' + PID + '/accounts:lookup', { email: emails }); if (!r.ok) throw new Error('lookup ' + brief(r)); return r.j.users || []; }
async function del(localId) { return http('POST', IT + '/v1/projects/' + PID + '/accounts:delete', { localId }); }
async function importUsers(users, rounds) {
  const r = await http('POST', IT + '/v1/projects/' + PID + '/accounts:batchCreate', { users, hashAlgorithm: 'PBKDF2_SHA256', rounds, allowOverwrite: false });
  if (!r.ok) throw new Error('batchCreate ' + brief(r));
  return r.j.error || [];
}
const rid = () => crypto.randomBytes(14).toString('hex').slice(0, 28);

async function migrate() {
  const p = await probe();
  if (!p.cfg.ok || !p.key) { console.log('RESULT: stop - sign-in is not ready (run enable first).'); return process.exitCode = 2; }
  const key = p.key;
  /* 1) a visitor can sign up with our email format */
  const testMail = 'h' + crypto.randomBytes(20).toString('hex') + '@hemichess.invalid';
  const su = await http('POST', IT + '/v1/accounts:signUp?key=' + key, { email: testMail, password: 'Pr0be-' + crypto.randomBytes(6).toString('hex'), returnSecureToken: true }, false);
  console.log('check sign-up    :', su.ok ? 'ok' : 'FAILED ' + brief(su));
  if (su.ok) { const d = await del(su.j.localId); console.log('  test user removed:', d.ok); }
  if (!su.ok) return process.exitCode = 2;
  /* 2) an imported PBKDF2 hash with the app's parameters lets the real password in */
  const salt = crypto.randomBytes(16), pw = 'Imp0rt-' + crypto.randomBytes(5).toString('hex');
  const hash = crypto.pbkdf2Sync(Buffer.from(pw, 'utf8'), salt, 100000, 32, 'sha256');
  const tmail = 'h' + crypto.randomBytes(20).toString('hex') + '@hemichess.invalid', tid = rid();
  const er = await importUsers([{ localId: tid, email: tmail, passwordHash: b64u(hash), salt: b64u(salt) }], 100000);
  console.log('check import     :', er.length ? 'FAILED ' + JSON.stringify(er) : 'ok');
  let good = false;
  if (!er.length) {
    const ok = await http('POST', IT + '/v1/accounts:signInWithPassword?key=' + key, { email: tmail, password: pw, returnSecureToken: true }, false);
    const bad = await http('POST', IT + '/v1/accounts:signInWithPassword?key=' + key, { email: tmail, password: pw + 'x', returnSecureToken: true }, false);
    good = ok.ok && !bad.ok;
    console.log('check sign-in    : right password', ok.ok ? 'accepted' : 'REJECTED ' + brief(ok), '| wrong password', bad.ok ? 'ACCEPTED (bad)' : 'rejected');
    const d = await del(tid); console.log('  test user removed:', d.ok);
  }
  if (!good) { console.log('RESULT: stop - the hash format is not compatible, nothing was imported.'); return process.exitCode = 2; }

  /* 3) real accounts */
  const users = await dbCall('GET', 'halfchess/users') || {};
  const owners = await dbCall('GET', 'halfchess/owners') || {};
  const keys = Object.keys(users).sort();
  console.log('accounts in DB   :', keys.length);
  const byRounds = {}, plan = [];
  const have = await lookup(keys.map(emailFor));
  const haveMail = {}; have.forEach(u => { haveMail[u.email] = u.localId; });
  for (const k of keys) {
    const rec = users[k], mail = emailFor(k);
    if (haveMail[mail]) { plan.push({ k, uid: haveMail[mail], how: 'already in sign-in' }); continue; }
    if (!rec || !rec.hash || !rec.salt || !/^[0-9a-f]+$/.test(rec.hash) || !/^[0-9a-f]+$/.test(rec.salt)) { console.log('  skip (no usable password record):', JSON.stringify(k)); continue; }
    const uid = rid(), it = rec.iter || 100000;
    (byRounds[it] = byRounds[it] || []).push({ localId: uid, email: mail, passwordHash: b64u(Buffer.from(rec.hash, 'hex')), salt: b64u(Buffer.from(rec.salt, 'hex')), displayName: String(rec.name || '').slice(0, 40) });
    plan.push({ k, uid, how: 'imported' });
  }
  for (const it of Object.keys(byRounds)) {
    const e = await importUsers(byRounds[it], Number(it));
    if (e.length) { console.log('import errors:', JSON.stringify(e)); return process.exitCode = 2; }
  }
  const upd = {}, upd2 = {};
  for (const x of plan) {
    if (owners[x.k] && owners[x.k] !== x.uid) { console.log('  conflict, left alone:', JSON.stringify(x.k)); continue; }
    upd['owners/' + x.k] = x.uid; upd2['uids/' + x.uid] = x.k;
    console.log('  ', JSON.stringify(x.k), '->', x.how);
  }
  await dbCall('PATCH', 'halfchess', Object.assign({}, upd, upd2));
  console.log('RESULT: ok -', plan.length, 'account(s) are now in sign-in and recorded in the database');
}

/* after the new sign-in is live: remove the old password hash / salt from every account that is safely in sign-in */
async function purge() {
  const users = await dbCall('GET', 'halfchess/users') || {}, owners = await dbCall('GET', 'halfchess/owners') || {};
  const keys = Object.keys(users).sort(), withOld = keys.filter(k => users[k] && (users[k].hash || users[k].salt || users[k].iter));
  console.log('accounts:', keys.length, '| with old password data:', withOld.length);
  const have = await lookup(keys.map(emailFor)), byMail = {}; have.forEach(u => { byMail[u.email] = u.localId; });
  let done = 0;
  for (const k of withOld) {
    const uid = byMail[emailFor(k)];
    if (!uid || owners[k] !== uid) { console.log('  NOT removed (not safely in sign-in yet):', JSON.stringify(k)); continue; }
    /* kept in a private place (the rules give clients no access to it) so nothing is lost */
    await dbCall('PUT', 'halfchess/_legacy/' + k, { hash: users[k].hash || null, salt: users[k].salt || null, iter: users[k].iter || null });
    await dbCall('PATCH', 'halfchess/users/' + k, { hash: null, salt: null, iter: null });
    done++; console.log('  cleaned', JSON.stringify(k));
  }
  const left = Object.values(await dbCall('GET', 'halfchess/users') || {}).filter(r => r && (r.hash || r.salt)).length;
  console.log('RESULT: cleaned', done, '| still holding old password data:', left);
}

/* end-to-end check against the live service: a throw-away account signs up, claims its name, writes its own data, is refused on someone else's; everything is removed again */
async function e2e() {
  const p = await probe(); if (!p.key) return process.exitCode = 2;
  const key = p.key, name = 'zzprobe' + crypto.randomBytes(3).toString('hex'), pw = 'Probe-' + crypto.randomBytes(5).toString('hex');
  let uid = null, bad = 0;
  const chk = (label, cond) => { if (!cond) bad++; console.log(cond ? 'ok  ' : 'FAIL', label); };
  const dbU = async (method, path, body, t) => { const r = await fetch(DB + '/' + dbEnc(path) + '.json' + (t ? '?auth=' + encodeURIComponent(t) : ''), { method, headers: { 'Content-Type': 'application/json' }, body: body == null ? undefined : JSON.stringify(body) }); return r.status; };
  try {
    const su = await http('POST', IT + '/v1/accounts:signUp?key=' + key, { email: emailFor(name), password: pw, returnSecureToken: true }, false);
    chk('sign up with the fixed address', su.ok); if (!su.ok) return;
    uid = su.j.localId; const t = su.j.idToken;
    chk('anonymous cannot claim a name', (await dbU('PATCH', 'halfchess', { ['users/' + name]: { name, created: 1, uid }, ['owners/' + name]: uid, ['uids/' + uid]: name })) >= 400);
    chk('signed-in user claims a free name (account + owner + binding together)', (await dbU('PATCH', 'halfchess', { ['users/' + name]: { name, created: Date.now(), uid, stats: { w: 0, l: 0, d: 0 } }, ['owners/' + name]: uid, ['uids/' + uid]: name }, t)) === 200);
    chk('the same name cannot be claimed by someone else (an existing real name)', (await dbU('PATCH', 'halfchess', { ['users/atmaca']: { name: 'x', created: 1, uid }, ['owners/atmaca']: uid }, t)) >= 400);
    chk('own presence can be written', (await dbU('PUT', 'halfchess/presence/' + name, { t: Date.now() }, t)) === 200);
    chk('anonymous cannot write presence', (await dbU('PUT', 'halfchess/presence/' + name, { t: 1 })) >= 400);
    chk("someone else's presence is refused", (await dbU('PUT', 'halfchess/presence/ahmed_hosam', { t: 1 }, t)) >= 400);
    chk("someone else's friends list is refused", (await dbU('PUT', 'halfchess/friends/ahmed_hosam/' + name, { n: 'x', ts: 1 }, t)) >= 400);
    chk("someone else's stats are refused", (await dbU('PUT', 'halfchess/users/ahmed_hosam/stats/w', 99999, t)) >= 400);
    chk("someone else's picture is refused", (await dbU('PUT', 'halfchess/avatars/ahmed_hosam/zz', 'x', t)) >= 400);
    chk('the name-to-owner map is not readable', (await dbU('GET', 'halfchess/owners/' + name, null, t)) >= 400);
    chk('own binding is readable', (await dbU('GET', 'halfchess/uids/' + uid, null, t)) === 200);
    const si = await http('POST', IT + '/v1/accounts:signInWithPassword?key=' + key, { email: emailFor(name), password: pw, returnSecureToken: true }, false);
    chk('sign in again with the same password', si.ok);
    const bp = await http('POST', IT + '/v1/accounts:signInWithPassword?key=' + key, { email: emailFor(name), password: pw + 'x', returnSecureToken: true }, false);
    chk('a wrong password is refused', !bp.ok);
  } finally {
    for (const pth of ['users/' + name, 'owners/' + name, 'presence/' + name, 'friends/' + name]) await dbCall('DELETE', 'halfchess/' + pth).catch(() => { });
    if (uid) { await dbCall('DELETE', 'halfchess/uids/' + uid).catch(() => { }); const d = await del(uid); console.log('test account removed:', d.ok); }
  }
  console.log(bad ? 'RESULT: FAILED ' + bad : 'RESULT: ALL OK');
  if (bad) process.exitCode = 2;
}

(async () => {
  await auth();
  if (MODE === 'probe') await probe();
  else if (MODE === 'enable') await enable();
  else if (MODE === 'migrate') await migrate();
  else if (MODE === 'purge') await purge();
  else if (MODE === 'e2e') await e2e();
  else throw new Error('unknown mode ' + MODE);
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
