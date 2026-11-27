// Run: node --test tests/status.test.js   (Node 20+, no dependencies)
// Loads the pure CORE block straight out of index.html, so the tests check the code the page runs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('/* CORE:start'), end = html.indexOf('/* CORE:end */');
assert.ok(start > 0 && end > start, 'CORE block markers not found in index.html');
const C = new Function(html.slice(start, end) + '\nreturn HEIR_CORE;')();
const CFG = { DEATH_SILENCE_HOURS: 72, DEATH_DROP_PCT: 90 };
const subtle = (globalThis.crypto || webcrypto).subtle;

/* ---------- status ---------- */
test('alive: recent trade, near the high', () => {
  const s = C.vitalStatus({ ageH: 0.2, price: 1, high24: 1.1 }, 'either', CFG);
  assert.equal(s.status, 'alive');
  assert.equal(s.by, null);
});

test('silence rule: dead at exactly 72h, alive just under 60%', () => {
  assert.equal(C.vitalStatus({ ageH: 72, price: 1, high24: 1 }, 'silence', CFG).status, 'dead');
  assert.equal(C.vitalStatus({ ageH: 71.99, price: 1, high24: 1 }, 'silence', CFG).status, 'fading');
  assert.equal(C.vitalStatus({ ageH: 43.2, price: 1, high24: 1 }, 'silence', CFG).status, 'alive'); // exactly 60% is not "above"
  assert.equal(C.vitalStatus({ ageH: 43.3, price: 1, high24: 1 }, 'silence', CFG).status, 'fading');
});

test('drop rule: dead at exactly 90% under the high (float-safe)', () => {
  const s = C.vitalStatus({ ageH: 0, price: 0.1, high24: 1 }, 'drop', CFG);
  assert.equal(s.status, 'dead');
  assert.equal(s.by, 'drop');
  assert.equal(C.vitalStatus({ ageH: 0, price: 0.1001, high24: 1 }, 'drop', CFG).status, 'fading');
  assert.equal(C.vitalStatus({ ageH: 0, price: 0.46, high24: 1 }, 'drop', CFG).status, 'alive');  // 54% = 60% of 90%, not above
  assert.equal(C.vitalStatus({ ageH: 0, price: 0.45, high24: 1 }, 'drop', CFG).status, 'fading');
});

test('rule choice is respected', () => {
  const v = { ageH: 100, price: 1, high24: 1 };
  assert.equal(C.vitalStatus(v, 'drop', CFG).status, 'alive');      // silence ignored under the drop rule
  assert.equal(C.vitalStatus(v, 'silence', CFG).status, 'dead');
  assert.equal(C.vitalStatus(v, 'either', CFG).status, 'dead');
  const w = { ageH: 0, price: 0.01, high24: 1 };
  assert.equal(C.vitalStatus(w, 'silence', CFG).status, 'alive');   // drop ignored under the silence rule
  assert.equal(C.vitalStatus(w, 'either', CFG).by, 'drop');
});

test('missing 24h high: drop is unknown, status falls back to silence', () => {
  const s = C.vitalStatus({ ageH: 1, price: 0.01, high24: null }, 'either', CFG);
  assert.equal(s.drop, null);
  assert.equal(s.known.drop, false);
  assert.equal(s.status, 'alive');
  assert.equal(C.vitalStatus({ ageH: 80, price: 0.01, high24: NaN }, 'either', CFG).status, 'dead');
});

test('deriveHigh24: candles first, then the 24h change, says which source', () => {
  assert.deepEqual(C.deriveHigh24({ price: 1, chg24: -50, candleHigh: 3 }), { value: 3, source: 'candles' });
  const d = C.deriveHigh24({ price: 1, chg24: -50, candleHigh: NaN });
  assert.equal(d.source, 'h24change');
  assert.ok(Math.abs(d.value - 2) < 1e-12);
  assert.deepEqual(C.deriveHigh24({ price: 1, chg24: 25 }), { value: 1, source: 'h24change' }); // price is above the open
  assert.deepEqual(C.deriveHigh24({ price: 1 }), { value: null, source: 'none' });
  assert.deepEqual(C.deriveHigh24({ price: 1, chg24: -100 }), { value: null, source: 'none' });
});

test('deriveHigh24 + vitalStatus: -95% in 24h is dead under the drop rule', () => {
  const hi = C.deriveHigh24({ price: 0.05, chg24: -95 });
  assert.equal(C.vitalStatus({ ageH: 0, price: 0.05, high24: hi.value }, 'drop', CFG).status, 'dead');
});

test('lastTrade from candles and from trade counts', () => {
  const now = Date.UTC(2026, 0, 10, 12, 0, 0);
  const sec = now / 1000;
  const c = C.lastTrade({ now, candles: [[sec - 3600 * 80, 1, 1, 1, 1, 5], [sec - 3600 * 2, 1, 1, 1, 1, 0]] });
  assert.equal(c.source, 'candles');
  assert.ok(Math.abs(c.ageH - 79) < 1e-9);  // end of the last traded hour
  assert.equal(C.lastTrade({ now, candles: [[sec - 1800, 1, 1, 1, 1, 9]] }).ageH, 0);
  const none = C.lastTrade({ now, candles: [[sec - 3600 * 10, 1, 1, 1, 1, 0]] });
  assert.equal(none.atLeast, true);
  assert.equal(C.lastTrade({ txns: { m5: { buys: 1, sells: 0 } } }).ageH, 0);
  assert.equal(C.lastTrade({ txns: { m5: { buys: 0, sells: 0 }, h1: { buys: 0, sells: 0 }, h6: { buys: 0, sells: 2 } } }).ageH, 1);
  const quiet = C.lastTrade({ txns: { h24: { buys: 0, sells: 0 } } });
  assert.deepEqual([quiet.ageH, quiet.atLeast], [24, true]);
});

test('unknown rule throws', () => {
  assert.throws(() => C.vitalStatus({ ageH: 1 }, 'vibes', CFG));
  assert.throws(() => C.ruleId('vibes', CFG));
});

/* ---------- CA validation ---------- */
test('isCA accepts real mints, rejects junk', () => {
  assert.equal(C.isCA('So11111111111111111111111111111111111111112'), true);
  assert.equal(C.isCA('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), true);
  assert.equal(C.isCA('EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'), true);
  assert.equal(C.isCA(''), false);
  assert.equal(C.isCA(null), false);
  assert.equal(C.isCA('0xdeadbeef'), false);
  assert.equal(C.isCA('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1O'), false); // O is not base58
  assert.equal(C.isCA('22222222222222222222222222222222'), false);           // base58, but decodes to 23 bytes
  assert.equal(C.isCA(' EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), false);
});

test('base58 round trip, including leading zeros', () => {
  const bytes = new Uint8Array([0, 0, 1, 2, 255, 128, 7]);
  assert.deepEqual(C.b58decode(C.b58encode(bytes)), bytes);
  assert.equal(C.b58encode(new Uint8Array(32)), '11111111111111111111111111111111');
  assert.throws(() => C.b58decode('0OIl'));
});

/* ---------- fingerprint ---------- */
test('will message format is exact', () => {
  const m = C.willMessage({ coin: 'A', heir: 'B', rule: 'silence-72h', ts: '2026-01-01T00:00:00.000Z' });
  assert.equal(m, 'HEIR will v1 | coin:A | heir:B | rule:silence-72h | ts:2026-01-01T00:00:00.000Z');
  assert.equal(C.willMessage({ coin: 'A', heir: '', rule: 'drop-90pct', ts: 'T' }), 'HEIR will v1 | coin:A | heir:none | rule:drop-90pct | ts:T');
  assert.equal(C.ruleId('either', CFG), 'either-72h-90pct');
  assert.equal(C.ruleFromId('drop-90pct'), 'drop');
});

test('fingerprint is SHA-256 of the exact message string', async () => {
  assert.equal(await C.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const msg = C.willMessage({ coin: 'So11111111111111111111111111111111111111112', heir: null, rule: 'silence-72h', ts: '2026-11-26T00:00:00.000Z' });
  const ref = require('node:crypto').createHash('sha256').update(msg, 'utf8').digest('hex');
  assert.equal(await C.sha256Hex(msg), ref);
  assert.notEqual(await C.sha256Hex(msg + ' '), ref);
});

test('verifyWill: real Ed25519 signature passes, tampered terms fail', async () => {
  const kp = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const w = { v: 1, coin: { ca: 'So11111111111111111111111111111111111111112' }, heir: { ca: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
    rule: 'either-72h-90pct', ts: '2026-11-26T10:00:00.000Z', signer: C.b58encode(pub) };
  const msg = C.willMessage({ coin: w.coin.ca, heir: w.heir.ca, rule: w.rule, ts: w.ts });
  w.signature = C.b58encode(new Uint8Array(await subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(msg))));
  const ok = await C.verifyWill(w);
  assert.equal(ok.sig, true);
  assert.equal(ok.matches, true);
  assert.equal(ok.fingerprint, await C.sha256Hex(msg));
  const bad = await C.verifyWill({ ...w, rule: 'silence-72h' });
  assert.equal(bad.sig, false);
  const mism = await C.verifyWill({ ...w, message: msg + 'x' });
  assert.equal(mism.matches, false);
  // share link round trip
  const back = C.decodeShare(C.encodeShare({ c: w.coin.ca, s: w.signature, note: 'é → ✓' }));
  assert.equal(back.s, w.signature);
  assert.equal(back.note, 'é → ✓');
  assert.equal(C.decodeShare('%%%not-base64'), null);
});

/* ---------- heir floor ---------- */
test('heirCheck', () => {
  const coin = 'So11111111111111111111111111111111111111112';
  assert.deepEqual(C.heirCheck(null, coin, 20000), { ok: true, none: true });
  assert.equal(C.heirCheck({ ca: coin, found: true, liq: 1e9 }, coin, 20000).code, 'same');
  assert.equal(C.heirCheck({ ca: 'X', found: false }, coin, 20000).code, 'nopair');
  assert.equal(C.heirCheck({ ca: 'X', found: true, liq: 19999 }, coin, 20000).code, 'floor');
  assert.equal(C.heirCheck({ ca: 'X', found: true, liq: 20000 }, coin, 20000).ok, true);
  assert.equal(C.heirCheck({ ca: 'X', found: true, liq: NaN }, coin, 20000).ok, false);
});

/* ---------- estate log ---------- */
test('estate log: the shipped empty file parses to no entries', () => {
  const shipped = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'estates.json'), 'utf8'));
  assert.deepEqual(C.parseEstateLog(shipped), { ok: true, estates: [], dropped: 0 });
});

test('estate log: malformed shapes are rejected', () => {
  for(const bad of [null, 42, 'x', [], {}, { estates: 'nope' }, { estates: {} }]){
    const r = C.parseEstateLog(bad);
    assert.equal(r.ok, false);
    assert.deepEqual(r.estates, []);
  }
});

test('estate log: bad entries are dropped, good ones normalised', () => {
  const r = C.parseEstateLog({ estates: [
    { id: 'a1', status: 'settled', coin: { ca: 'So11111111111111111111111111111111111111112', symbol: 'OLD' },
      heir: { ca: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'NEW' }, diedAt: '2026-11-01T00:00:00Z', holders: 120, solPassed: 3.5 },
    { id: 'a2', status: 'open', coin: { ca: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' }, heir: null, holders: -4 },
    { id: 'b1', status: 'exploded', coin: { ca: 'So11111111111111111111111111111111111111112' } },
    { id: 'b2', status: 'open', coin: { ca: 'not-an-address' } },
    { id: 'b3', status: 'open', coin: { ca: 'So11111111111111111111111111111111111111112' }, heir: { ca: 'nope' } },
    null, 'string'
  ] });
  assert.equal(r.ok, true);
  assert.equal(r.estates.length, 2);
  assert.equal(r.dropped, 5);
  assert.equal(r.estates[0].diedAt, Date.UTC(2026, 10, 1));
  assert.equal(r.estates[0].solPassed, 3.5);
  assert.equal(r.estates[1].heir, null);
  assert.equal(r.estates[1].holders, null);   // negative numbers are not counts
});
