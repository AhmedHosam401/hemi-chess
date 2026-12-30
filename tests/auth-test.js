/* sign-in: sign up, sign in, wrong password, token on every write, token renewal, restore after the page storage was wiped, re-sign-in prompt */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9150);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: {} });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(mp => { window.__HC_DB = 'http://localhost:' + mp; }, MP);
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]');
  const call = (fn, ...a) => pg.evaluate(async ([fn, a]) => { try { const r = await window.__hc.acc[fn](...a); return { ok: true, r: r && r.name ? { name: r.name } : r }; } catch (e) { return { ok: false, m: e && e.message, c: e && e.code, st: e && e.status }; } }, [fn, a]);

  /* 1) sign up */
  let r = await call('signup', 'Alice', 'secret1');
  ok(r.ok && r.r.name === 'Alice', 'sign up works');
  const u = db.get('halfchess/users/alice'), uid = db.get('halfchess/owners/alice');
  ok(u && u.name === 'Alice' && !u.hash && !u.salt, 'the account record has the name and no password material');
  ok(uid && db.get('halfchess/uids/' + uid) === 'alice' && u.uid === uid, 'the sign-in user owns the name (owners + uids + record agree)');
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('hc_acct')).key) === 'alice', 'the account is remembered on the device');
  ok(await pg.evaluate(() => !!JSON.parse(localStorage.getItem('hc_tok') || 'null')), 'the sign-in token is remembered on the device');
  ok(await pg.evaluate(() => /(^|; )hct=/.test(document.cookie)), 'the token is also kept in the session cookie');
  /* 2) a write carries the token */
  db.authSeen.length = 0;
  await pg.evaluate(() => window.__hc.acc.net.put('halfchess/presence/alice', { t: Date.now() }));
  const w = db.authSeen.find(x => x.method === 'PUT' && x.path === 'halfchess/presence/alice');
  ok(w && /^idt-/.test(w.auth || ''), 'a write to the account\'s own space carries the sign-in token');
  /* 3) same name again */
  r = await call('signup', 'alice', 'other77');
  ok(!r.ok && r.m === 'taken', 'the same name (any letter case) is refused');
  /* 4) logout, wrong password, unknown name, right password */
  await pg.evaluate(() => window.__hc.acc.logout());
  ok(await pg.evaluate(() => !localStorage.getItem('hc_tok') && !localStorage.getItem('hc_acct') && !/(^|; )hct=/.test(document.cookie)), 'logging out removes the account, the token and the cookie');
  r = await call('login', 'Alice', 'wrongpw');
  ok(!r.ok && r.m === 'wrong', 'a wrong password is reported as wrong');
  r = await call('login', 'Nobody', 'secret1');
  ok(!r.ok && r.m === 'notfound', 'an unknown name is reported as not found');
  r = await call('login', 'ALICE', 'secret1');
  ok(r.ok && r.r.name === 'Alice', 'the right password signs in (name in any letter case)');
  /* 5) token renewal: an expired token is renewed before the next request */
  const old = await pg.evaluate(() => JSON.parse(localStorage.getItem('hc_tok')).idt);
  await pg.evaluate(() => { const t = JSON.parse(localStorage.getItem('hc_tok')); t.exp = Date.now() - 1000; localStorage.setItem('hc_tok', JSON.stringify(t)); });
  await pg.reload(); await pg.waitForSelector('#bnav [data-tab=modes]');
  db.authSeen.length = 0;
  await pg.evaluate(() => window.__hc.acc.net.put('halfchess/presence/alice', { t: Date.now() }));
  const w2 = db.authSeen.find(x => x.method === 'PUT' && x.path === 'halfchess/presence/alice');
  ok(w2 && /^idt-/.test(w2.auth || '') && w2.auth !== old, 'an expired token is renewed and the write carries the new one');
  /* 6) storage wiped, cookie kept: the account comes back */
  await pg.evaluate(() => { localStorage.removeItem('hc_acct'); localStorage.removeItem('hc_tok'); });
  await pg.reload(); await pg.waitForSelector('#bnav [data-tab=modes]');
  await pg.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('hc_acct') || 'null') && JSON.parse(localStorage.getItem('hc_tok') || 'null'); } catch (e) { return false; } }, null, { timeout: 5000 }).catch(() => { });
  ok(await pg.evaluate(() => { const a = JSON.parse(localStorage.getItem('hc_acct') || 'null'), t = JSON.parse(localStorage.getItem('hc_tok') || 'null'); return !!a && a.key === 'alice' && !!t && t.key === 'alice'; }), 'after the page storage is wiped the cookie signs the account back in with a token');
  /* 7) fingerprint check uses the real password */
  ok((await pg.evaluate(() => window.__hc.acc.verify('alice', 'secret1'))) === true && (await pg.evaluate(() => window.__hc.acc.verify('alice', 'nope123'))) === false, 'the password check used before turning the fingerprint on says yes / no correctly');
  /* 8) an account that has no token yet is asked for the password once */
  const ctx2 = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx2.addInitScript(mp => { window.__HC_DB = 'http://localhost:' + mp; window.__HC_REAUTH = true; try { localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice' })); } catch (e) { } }, MP);
  const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(String(e)));
  await p2.goto(URL); await p2.waitForSelector('#raPass', { timeout: 6000 }).catch(() => { });
  ok(await p2.locator('#raPass').count() === 1, 'a signed-in account without a token is asked for the password');
  await p2.fill('#raPass', 'badbad1'); await p2.click('[data-v=go]'); await p2.waitForTimeout(600);
  ok((await p2.locator('#raErr').innerText()).length > 0, 'a wrong password shows a message and keeps the dialog');
  await p2.fill('#raPass', 'secret1'); await p2.click('[data-v=go]');
  await p2.waitForFunction(() => !document.querySelector('#dlg').open, null, { timeout: 5000 }).catch(() => { });
  ok(await p2.evaluate(() => !document.querySelector('#dlg').open) && await p2.evaluate(() => !!JSON.parse(localStorage.getItem('hc_tok') || 'null')), 'the right password closes the dialog and stores the token');
  /* 9) after a reload (an update) the sign-in comes back by itself: from the cookie, or from the second copy that is put back after the page starts */
  await p2.evaluate(() => { localStorage.removeItem('hc_tok'); });
  await p2.reload(); await p2.waitForSelector('#bnav [data-tab=modes]'); await p2.waitForTimeout(2600);
  ok(await p2.evaluate(() => !document.querySelector('#dlg').open && window.__hc.acc.fb.forKey('alice')), 'a lost token is recovered after a reload without asking');
  await p2.waitForTimeout(900);
  await p2.evaluate(() => { localStorage.removeItem('hc_tok'); localStorage.removeItem('hc_acct'); document.cookie = 'hct=;max-age=0;path=/'; document.cookie = 'hcs=;max-age=0;path=/'; });
  await p2.reload(); await p2.waitForSelector('#bnav [data-tab=modes]'); await p2.waitForTimeout(2600);
  ok(await p2.evaluate(() => !document.querySelector('#dlg').open && window.__hc.acc.fb.forKey('alice') && !!localStorage.getItem('hc_acct')), 'storage and cookies wiped: the second copy brings the account and its sign-in back');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  await br.close(); db.close && db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(2); });
