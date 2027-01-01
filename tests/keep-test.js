/* the sign-in survives a wiped page: it is also kept by the phone's password manager (faked here, outside the page's storage) */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9173);
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const KEPT = { cred: null, silent: true, calls: [] };
(async () => {
  const db = await mock.create(MP, { halfchess: {} });
  const br = await chromium.launch();
  async function open(manager) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.exposeBinding('__kept', (_, op, val) => {
      KEPT.calls.push(op);
      if (op === 'store') { KEPT.cred = val; KEPT.silent = true; return null; }
      if (op === 'forget') { KEPT.silent = false; return null; }
      return KEPT.cred && (val !== 'silent' || KEPT.silent) ? KEPT.cred : null;
    });
    await ctx.addInitScript(([mp, manager]) => {
      window.__HC_DB = 'http://localhost:' + mp; window.__HC_REAUTH = 1;
      if (!manager) { try { delete window.PasswordCredential; window.PasswordCredential = undefined; } catch (e) { } return; }
      window.PasswordCredential = function (o) { Object.assign(this, o); };
      Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
        store: c => window.__kept('store', { id: c.id, password: c.password }),
        get: o => window.__kept('get', o.mediation),
        preventSilentAccess: () => window.__kept('forget')
      } });
    }, [MP, manager]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.acc, null, { timeout: 15000 });
    return { ctx, pg };
  }
  const who = pg => pg.evaluate(() => (JSON.parse(localStorage.getItem('hc_acct') || 'null') || {}).key || null);
  const dlg = pg => pg.evaluate(() => document.querySelector('#dlg').open ? document.querySelector('#dlg h2').textContent : null);

  let a = await open(true);
  await a.pg.evaluate(() => window.__hc.acc.signup('Tester', 'secret123')); await a.pg.waitForTimeout(600);
  ok(KEPT.cred && KEPT.cred.password === 'secret123' && /^tester$/i.test(KEPT.cred.id), 'signing up hands the sign-in to the password manager');
  await a.ctx.close();

  /* everything the site stored is gone */
  a = await open(true); await a.pg.waitForTimeout(4200);
  ok(await who(a.pg) === 'tester', 'a wiped page signs itself back in');
  ok(await dlg(a.pg) === null, 'no window in the way: ' + await dlg(a.pg));

  /* only the sign-in token is gone */
  await a.pg.evaluate(() => { localStorage.removeItem('hc_tok'); document.cookie = 'hct=;max-age=0;path=/'; return new Promise(r => { const q = indexedDB.open('hc_mirror', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').delete('hc_tok'); t.oncomplete = () => r(); }; }); });
  await a.pg.reload(); await a.pg.waitForTimeout(4200);
  ok(await dlg(a.pg) === null && await a.pg.evaluate(() => !!localStorage.getItem('hc_tok')), 'a lost token is renewed quietly, no «sign in again» window: ' + await dlg(a.pg));

  /* signing out on purpose stays signed out */
  await a.pg.evaluate(() => window.__hc.acc.logout()); await a.pg.reload(); await a.pg.waitForTimeout(4200);
  ok(await who(a.pg) === null && KEPT.silent === false, 'after signing out it stays out');
  await a.ctx.close();

  /* a browser without a password manager: nothing breaks */
  a = await open(false); await a.pg.waitForTimeout(3000);
  ok(await who(a.pg) === null && await dlg(a.pg) === null, 'without a password manager nothing changes');
  await br.close(); db.close && db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
