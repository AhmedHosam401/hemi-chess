/* Database rules test: runs the real database.rules.json in the Firebase emulator (see .github/workflows/rules-test.yml).
   Checks who may write what: an account only changes its own space, names are claimed once, guests can still play. */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const RULES = fs.readFileSync(path.join(__dirname, '..', '..', 'database.rules.json'), 'utf8');
let bad = 0;
async function expect(label, p, shouldPass) {
  try { await (shouldPass ? assertSucceeds(p) : assertFails(p)); console.log('ok  ', label); }
  catch (e) { bad++; console.log('FAIL', label, '-', String(e && e.message || e).slice(0, 160)); }
}
(async () => {
  const [host, port] = (process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000').split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-hemichess', database: { rules: RULES, host, port: +port } });
  const H = 'halfchess/';
  const seed = async () => {
    await env.clearDatabase();
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.database();
      await db.ref(H + 'owners').set({ alice: 'UA', bob: 'UB' });
      await db.ref(H + 'uids').set({ UA: 'alice', UB: 'bob' });
      await db.ref(H + 'users').set({
        alice: { name: 'Alice', created: 1, uid: 'UA', stats: { w: 2, l: 1, d: 0 } },
        bob: { name: 'Bob', created: 1, uid: 'UB', stats: { w: 0, l: 0, d: 0 } },
        legacy: { name: 'Legacy', created: 1, salt: 'aa', iter: 100000, hash: 'bb', stats: { w: 0, l: 0, d: 0 } }
      });
      await db.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1200, g: 0 });
      await db.ref(H + 'rank/blitz/bob').set({ n: 'Bob', r: 1200, g: 0 });
      await db.ref(H + 'rooms/ABCD2').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'Alice' }, b: { id: 'u:bob', name: 'Bob' }, res: { r: '1-0', why: 'mate' } });
      await db.ref(H + 'rooms/EFGH3').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'Alice' }, b: { id: 'u:bob', name: 'Bob' }, res: { r: '1-0', why: 'mate' } });
      await db.ref(H + 'rooms/EFGH4').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'Alice' }, b: { id: 'u:bob', name: 'Bob' }, res: { r: '1-0', why: 'mate' } });
      await db.ref(H + 'rooms/EFGH5').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'Alice' }, b: { id: 'u:bob', name: 'Bob' }, res: { r: '1-0', why: 'mate' } });
      await db.ref(H + 'invites/bob/alice').set({ code: 'ABCD2', name: 'Alice', ts: 1 });
    });
  };
  await seed();
  const A = env.authenticatedContext('UA').database(), B = env.authenticatedContext('UB').database(), C = env.authenticatedContext('UC').database(), D = env.authenticatedContext('UD').database();
  const G = env.unauthenticatedContext().database();
  const img = 'data:image/png;base64,iVBORw0KGgo=';
  const T = { '.sv': 'timestamp' };

  /* reading */
  await expect('anyone can read an account record (name, stats)', G.ref(H + 'users/alice/name').get(), true);
  await expect('nobody but the owner can read the name-to-owner map', B.ref(H + 'owners/alice').get(), false);
  await expect('a user cannot read another user\'s binding', B.ref(H + 'uids/UA').get(), false);
  await expect('a user can read their own binding', A.ref(H + 'uids/UA').get(), true);

  /* picture */
  await expect('guest cannot set a picture', G.ref(H + 'avatars/alice').set(img), false);
  await expect('another account cannot set my picture', B.ref(H + 'avatars/alice').set(img), false);
  await expect('another account cannot delete my picture', B.ref(H + 'avatars/alice').remove(), false);
  await expect('I can set my own picture', A.ref(H + 'avatars/alice').set(img), true);

  /* stats */
  await expect('guest cannot change stats', G.ref(H + 'users/alice/stats/w').set(3), false);
  await expect('another account cannot change my stats', B.ref(H + 'users/alice/stats/w').set(3), false);
  await expect('I can add one win to my stats', A.ref(H + 'users/alice/stats/w').set(3), true);
  await expect('I cannot add two wins at once', A.ref(H + 'users/alice/stats/w').set(6), false);

  /* rating */
  await expect('another account cannot change my rating', B.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1216, g: 1, lg: 'ABCD2' }), false);
  await expect('guest cannot change a rating', G.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1216, g: 1, lg: 'ABCD2' }), false);
  await expect('I can write my rating after a real finished game', A.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1216, g: 1, lg: 'ABCD2' }), true);
  await expect('the same game cannot be counted twice', A.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1230, g: 2, lg: 'ABCD2' }), false);
  await expect('a jump of 100 points is refused', B.ref(H + 'rank/blitz/bob').set({ n: 'Bob', r: 1100, g: 1, lg: 'ABCD2' }), false);
  await expect('my own row cannot jump by more than the cap', (async () => { await env.withSecurityRulesDisabled(c => c.database().ref(H + 'rooms/WXYZ3').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'A' }, b: { id: 'u:bob', name: 'B' }, res: { r: '1-0', why: 'mate' } })); return A.ref(H + 'rank/blitz/alice').set({ n: 'Alice', r: 1300, g: 2, lg: 'WXYZ3' }); })(), false);
  await expect('a rating needs a finished game that has me in it', B.ref(H + 'rank/blitz/bob').set({ n: 'Bob', r: 1184, g: 1, lg: 'NOPE2' }), false);

  /* friends, invites, presence, puzzles */
  await expect('I can add a friend to my own list', A.ref(H + 'friends/alice/bob').set({ n: 'Bob', ts: 1 }), true);
  await expect('another account cannot add friends to my list', B.ref(H + 'friends/alice/bob').set({ n: 'Bob', ts: 1 }), false);
  await expect('guest cannot add friends', G.ref(H + 'friends/alice/bob').set({ n: 'Bob', ts: 1 }), false);
  await expect('I can send an invite as myself', A.ref(H + 'invites/bob/alice').set({ code: 'ABCD3', name: 'Alice', ts: T }), true);
  await expect('I cannot send an invite as someone else', B.ref(H + 'invites/carol/alice').set({ code: 'ABCD3', name: 'Alice', ts: 2 }), false);
  await expect('a third account cannot invite as me', C.ref(H + 'invites/bob/alice').set({ code: 'ABCD9', name: 'Alice', ts: 3 }), false);
  await expect('the receiver can dismiss an invite', B.ref(H + 'invites/bob/alice').remove(), true);
  await expect('another account cannot dismiss my invites', C.ref(H + 'invites/alice/bob').remove(), false);
  await expect('I can show that I am online', A.ref(H + 'presence/alice').set({ t: Date.now() }), true);
  await expect('another account cannot fake my presence', B.ref(H + 'presence/alice').set({ t: Date.now() }), false);
  await expect('guest cannot fake presence', G.ref(H + 'presence/alice').set({ t: Date.now() }), false);
  await expect('I can save my puzzle progress', A.ref(H + 'puz/alice').set('0101'), true);
  await expect('another account cannot change my puzzle progress', B.ref(H + 'puz/alice').set('1111'), false);

  /* saved games */
  await expect('another account cannot save a game into my history', B.ref(H + 'archive/alice/ABCD2').set({ ts: 1, k: 'on', w: 'Alice', b: 'Bob', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1 }), false);
  await expect('I can save my own finished online game', A.ref(H + 'archive/alice/ABCD2').set({ ts: 1, k: 'on', w: 'Alice', b: 'Bob', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1 }), true);
  await expect('a saved game can carry the time left after each move', A.ref(H + 'archive/alice/cabc123def').set({ ts: 1, k: 'cpu', w: 'Alice', b: 'Computer', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1, lv: 3, cl: '300 300 297 295 290 288' }), true);
  await expect('the move times must be a text', A.ref(H + 'archive/alice/cabc456def').set({ ts: 1, k: 'cpu', w: 'Alice', b: 'Computer', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1, lv: 3, cl: [300, 300] }), false);
  await expect('an online game can carry my rating change', A.ref(H + 'archive/alice/EFGH3').set({ ts: 1, k: 'on', w: 'Alice', b: 'Bob', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1, o: 'bob', d: -7 }), true);
  await expect('the rating change must be a number', A.ref(H + 'archive/alice/EFGH4').set({ ts: 1, k: 'on', w: 'Alice', b: 'Bob', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1, o: 'bob', d: '+8' }), false);
  await expect('the rating change cannot be absurdly large', A.ref(H + 'archive/alice/EFGH5').set({ ts: 1, k: 'on', w: 'Alice', b: 'Bob', r: '1-0', why: 'mate', mv: 'e2e4e7e5g1f3', c: 1, o: 'bob', d: 900 }), false);

  /* claiming a name */
  const signup = (db, key, uid) => db.ref('halfchess').update({ ['users/' + key]: { name: key, created: 1, uid, stats: { w: 0, l: 0, d: 0 } }, ['owners/' + key]: uid, ['uids/' + uid]: key });
  await expect('a new sign-in can create an account with a free name', signup(C, 'carol', 'UC'), true);
  await expect('a name that is taken cannot be claimed again', signup(D, 'carol', 'UD'), false);
  await expect('an existing name cannot be taken over', signup(D, 'alice', 'UD'), false);
  await expect('a legacy name that is not yet claimed cannot be created over', signup(D, 'legacy', 'UD'), false);
  await expect('an account cannot be created with someone else\'s sign-in id', signup(D, 'dave', 'UC'), false);
  await expect('one sign-in cannot claim a second name', signup(C, 'carol2', 'UC'), false);
  await expect('a name cannot be claimed without its account record', D.ref(H + 'owners/zed').set('UD'), false);
  await expect('a binding cannot be written without its name claim', D.ref(H + 'uids/UD').set('zed'), false);
  await expect('a sign-in cannot write another sign-in\'s binding', D.ref(H + 'uids/UC').set('mallory'), false);
  await expect('a guest cannot claim a name', signup(G, 'erin', 'UE'), false);


  /* seats in rooms belong to their account */
  const seatOf = id => ({ id, name: 'X' });
  await expect('I can take a seat in a 2-player room as myself', A.ref(H + 'rooms/SEAT2/w').set(seatOf('u:alice')), true);
  await expect('I cannot take a seat as another account', A.ref(H + 'rooms/SEAT3/b').set(seatOf('u:bob')), false);
  await expect('a guest cannot take an account seat', G.ref(H + 'rooms/SEAT4/w').set(seatOf('u:alice')), false);
  await expect('a guest can take a guest seat', G.ref(H + 'rooms/SEAT5/w').set(seatOf('g8f3k')), true);
  await expect('a computer seat can be set by anyone', A.ref(H + 'rooms/SEAT6/b').set(seatOf('bot:3')), true);
  const dseat = (db, n, i, id) => db.ref(H + n + '/SEAT7/p/' + i).set({ id, name: 'X', k: 'hum', r: 1200 });
  await expect('team rooms: I can sit as myself', dseat(A, 'duo', 0, 'u:alice'), true);
  await expect('team rooms: I cannot sit as another account', dseat(A, 'duo', 1, 'u:bob'), false);
  await expect('4-player cards: I cannot sit as another account', dseat(B, 'cc', 1, 'u:alice'), false);
  await expect('quad rooms: I cannot sit as another account', dseat(B, 'quad', 1, 'u:alice'), false);
  await expect('quad rooms: a guest can sit', dseat(G, 'quad', 2, 'g777'), true);

  /* a 1v1 rating needs a real, different opponent */
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.database();
    await db.ref(H + 'rooms/GUEST9').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:alice', name: 'A' }, b: { id: 'g555', name: 'G' }, res: { r: '1-0', why: 'mate' } });
    await db.ref(H + 'rooms/SELF9').set({ created: 1, bd: 'h', mv: 'e2e4e7e5g1f3', w: { id: 'u:bob', name: 'A' }, b: { id: 'u:bob', name: 'B' }, res: { r: '1-0', why: 'mate' } });
    await db.ref(H + 'rank/bullet/bob').set({ n: 'Bob', r: 1200, g: 0 });
  });
  await expect('a game against a guest does not move my rating', B.ref(H + 'rank/blitz/bob').set({ n: 'Bob', r: 1216, g: 1, lg: 'GUEST9' }), false);
  await expect('a game where both seats are the same account does not move my rating', B.ref(H + 'rank/bullet/bob').set({ n: 'Bob', r: 1216, g: 1, lg: 'SELF9' }), false);

  /* invites: no flooding */
  await expect('first invite goes through', A.ref(H + 'invites/carol/alice').set({ code: 'RATE2', name: 'Alice', ts: T }), true);
  await expect('a second invite to the same player right away is refused', A.ref(H + 'invites/carol/alice').set({ code: 'RATE3', name: 'Alice', ts: T }), false);
  await expect('an invite with a made-up time is refused', A.ref(H + 'invites/dave/alice').set({ code: 'RATE4', name: 'Alice', ts: 5 }), false);

  /* a draw by agreement lives in the room (Duo, Hand & Brain, Alliance, Card chess) */
  for (const g of ['duo', 'quad', 'cc']) {
    await expect(g + ': a draw offer can be made', A.ref(H + g + '/DW1/dw').set({ by: 0, ply: 12, ok: { 0: true } }), true);
    await expect(g + ': another seat can agree', B.ref(H + g + '/DW1/dw/ok/1').set(true), true);
    await expect(g + ': another seat can decline', B.ref(H + g + '/DW1/dw/no/2').set(true), true);
    await expect(g + ': the offer can be withdrawn', A.ref(H + g + '/DW1/dw').remove(), true);
    await expect(g + ': an offer from a seat that does not exist is refused', A.ref(H + g + '/DW2/dw').set({ by: 7, ply: 1 }), false);
    await expect(g + ': an offer without its move count is refused', A.ref(H + g + '/DW2/dw').set({ by: 0 }), false);
    await expect(g + ': an offer with extra fields is refused', A.ref(H + g + '/DW2/dw').set({ by: 0, ply: 1, x: 1 }), false);
    await expect(g + ': an answer that is not "yes" is refused', A.ref(H + g + '/DW2/dw').set({ by: 0, ply: 1, ok: { 1: false } }), false);
    await expect(g + ': an answer from seat 9 is refused', A.ref(H + g + '/DW2/dw').set({ by: 0, ply: 1, ok: { 9: true } }), false);
    await expect(g + ': an answer with no open offer is refused', A.ref(H + g + '/DW3/dw/ok/1').set(true), false);
  }

  /* puzzle race: a friendly room; seats, the start and the results are protected */
  const RC = H + 'race/12345', race = { v: 1, created: Date.now(), host: 'gGUEST', n: 3, md: 'n', val: 5, bd: 'h', p: { 0: { id: 'gGUEST', name: 'Guest' } } };
  await expect('race: a guest can open one', G.ref(RC).set(race), true);
  await expect('race: anyone can read it', G.ref(RC).get(), true);
  await expect('race: a guest cannot sit down as an account', G.ref(RC + '/p/1').set({ id: 'u:alice', name: 'Alice' }), false);
  await expect('race: an account can sit down as itself', B.ref(RC + '/p/1').set({ id: 'u:bob', name: 'Bob' }), true);
  await expect('race: a taken seat cannot be taken over', G.ref(RC + '/p/1').set({ id: 'gOTHER', name: 'Other' }), false);
  await expect('race: there is no fifth seat', G.ref(RC + '/p/4').set({ id: 'gFIVE', name: 'Five' }), false);
  await expect('race: the settings change before the start', G.ref(RC).update({ val: 10 }), true);
  await expect('race: the start', G.ref(RC).update({ set: '[]', st: T }), true);
  await expect('race: settings are locked after the start', G.ref(RC).update({ val: 5 }), false);
  await expect('race: the puzzles cannot be swapped', G.ref(RC + '/set').set('[1]'), false);
  await expect('race: nobody sits down after the start', G.ref(RC + '/p/2').set({ id: 'gLATE', name: 'Late' }), false);
  await expect('race: a result grows', G.ref(RC + '/r/0').set('1'), true);
  await expect('race: a result grows again', G.ref(RC + '/r/0').set('10'), true);
  await expect('race: a result cannot be rewritten', G.ref(RC + '/r/0').set('11'), false);
  await expect('race: a result is only right and wrong marks', G.ref(RC + '/r/1').set('x'), false);
  await expect('race: finishing', G.ref(RC).update({ 'done/0': true, 't/0': 4200 }), true);
  await expect('race: a heartbeat', G.ref(RC + '/seen/0').set(T), true);
  await expect('race: a player who left is marked', B.ref(RC + '/out/0').set(true), true);
  await expect('race: nothing else can be stored there', G.ref(RC + '/junk').set(1), false);
  await expect('race: the room can be closed', G.ref(RC).remove(), true);

  /* guests still play */
  await expect('a guest can open an online room', G.ref(H + 'rooms/GUEST2').set({ created: Date.now(), v: 1 }), true);
  await expect('a guest can join the matching queue', G.ref(H + 'queue/Q1').set({ n: 'Guest', i: 'g123', t: 1, t0: 1, c: 1 }), true);

  await env.cleanup();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(2); });
