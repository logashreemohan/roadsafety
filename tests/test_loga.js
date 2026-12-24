/* Automated Verification Suite — RightTrauma Loga Modules (#1, #2, #4)
 * Run: node tests/test_loga.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const C = require('../contract.js');
const E = require('../engine.js');
const S = require('../sms.js');

const rawSeed = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'hospitals.json'), 'utf8')
);
const NOW = Date.parse('2026-12-23T10:00:00.000Z');
const seedHospitals = C.hydrateSeedHospitals(rawSeed, NOW);

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`PASS  ${name}`);
  passed++;
}

(async () => {
  // 1. Freshness Decay (#2)
  await test('Freshness Decay tiers & exact staleness penalties', () => {
    const fresh = E.computeFreshness(new Date(NOW - 0.5 * 3600000).toISOString(), NOW);
    const aging = E.computeFreshness(new Date(NOW - 3.5 * 3600000).toISOString(), NOW);
    const stale = E.computeFreshness(new Date(NOW - 8.0 * 3600000).toISOString(), NOW);
    const missing = E.computeFreshness(null, NOW);

    assert.strictEqual(fresh.tier, 'FRESH');
    assert.strictEqual(fresh.stalenessPenalty, 0);
    assert.strictEqual(aging.tier, 'AGING');
    assert.strictEqual(aging.stalenessPenalty, 6);
    assert.strictEqual(stale.tier, 'STALE');
    assert.strictEqual(stale.stalenessPenalty, 15);
    assert.strictEqual(missing.tier, 'STALE');
    assert.strictEqual(missing.stalenessPenalty, 15);
  });

  // 2. Speed multiplier direction (Rain/Night INCREASE drive time)
  await test('Monsoon (0.78x) and Night (0.86x) slow speed and increase drive time', () => {
    const clearDay = E.computeEffectiveDriveTime(20, { rain: false, night: false });
    const monsoonNight = E.computeEffectiveDriveTime(20, { rain: true, night: true });
    assert.ok(monsoonNight.driveMin > clearDay.driveMin, 'Rain+night must be slower than clear day');
    assert.ok(monsoonNight.driveMin >= Math.floor(clearDay.driveMin * 1.4), 'Should increase ~1.49x');
  });

  // 3. Stale EMT warning on top-ranked hospital
  await test('Top-ranked stale hospital attaches explicit EMT warning', () => {
    const allStale = seedHospitals.map((h) =>
      Object.assign({}, h, { lastHeartbeatTs: new Date(NOW - 9 * 3600000).toISOString() })
    );
    const res = E.dispatch(
      { conscious: false, breathing: true, bleeding: true, highEnergy: true },
      C.DEFAULT_CRASH_LOC,
      allStale,
      { rain: true, night: true },
      { nowTs: NOW, refId: '482' }
    );
    assert.ok(
      res.warnings.some((w) => w.includes('call before bypassing CHC')),
      'Expected stale CT warning'
    );
  });

  // 4. Stabilize-First flips on long Monsoon-Night L1 ETA
  await test('Stabilize-First triggers when L1 ETA > 40m', () => {
    const remoteLoc = { lat: 20.145, lon: 85.552, label: 'Remote West NH-16' };
    // Make AIIMS far enough to exceed 40m in monsoon-night by moving crash slightly west
    const farWest = { lat: 20.12, lon: 85.46, label: 'Very Remote NH-16' };
    const res = E.dispatch(
      { conscious: false, breathing: true, bleeding: true, highEnergy: true },
      farWest,
      seedHospitals,
      { rain: true, night: true },
      { nowTs: NOW, refId: '501' }
    );
    assert.strictEqual(res.mode, 'STABILIZE_FIRST');
    assert.ok(res.stopover && res.stopover.id, 'Stopover CHC must be assigned');
    assert.ok(res.breakdown.drive > 40, 'Direct L1 drive must exceed 40m');
    assert.ok(remoteLoc.lat > 0);
  });

  // 5. Outbound RT1 SMS encoding <= 160 chars including all modifiers
  await test('Outbound RT1 SMS stays <=160 chars with all clinical tags', () => {
    const res = E.dispatch(
      {
        conscious: true,
        breathing: true,
        bleeding: false,
        highEnergy: true,
        uncertainInput: true,
        emt: { spine: true, pediatric: true, pregnant: true, unhelmeted2W: true, hr: 120, sbp: 100 },
      },
      C.DEFAULT_CRASH_LOC,
      seedHospitals,
      { rain: true, night: true },
      { nowTs: NOW, refId: '482' }
    );
    const sms = S.encodeOutboundSMS(res);
    assert.ok(sms.startsWith('RT1|'), 'Must start with RT1|');
    assert.ok(sms.endsWith('|#482'), 'Must end with |#482');
    assert.ok(sms.length <= 160, `SMS too long: ${sms.length}`);
    for (const tag of ['SPN', 'PED', 'OB', 'SI+', 'UNC', 'UNH']) {
      assert.ok(sms.includes(tag), `Missing tag ${tag} in ${sms}`);
    }
    assert.strictEqual(res.level, 'L1', 'SI=1.20 should upgrade triage to L1');
  });

  // 6. Inbound HB|... full & partial parser + live diversion
  await test('HB|... parser handles full & partial SMS and diverts live', () => {
    const before = E.dispatch(
      { conscious: false, breathing: true, bleeding: true, highEnergy: true },
      { lat: 20.214, lon: 85.695 },
      seedHospitals,
      { rain: true, night: true },
      { nowTs: NOW, refId: '482' }
    );
    assert.strictEqual(before.primary.id, 'AIIMS');

    // Full format
    const full = S.parseHeartbeatSMS('HB|CAPITAL|CT1|NS1|BLD2|ICU5|W10', seedHospitals, NOW);
    assert.strictEqual(full.ok, true);
    assert.strictEqual(full.updatedHospital.neuro, 1);
    assert.strictEqual(full.updatedHospital.icuBeds, 5);
    assert.strictEqual(full.updatedHospital.erWaitMin, 10);

    // Partial format (from Page 3 handoff clip)
    const partial = S.parseHeartbeatSMS('hb|aiims|ct0|icu1|w40', seedHospitals, NOW);
    assert.strictEqual(partial.ok, true);
    assert.strictEqual(partial.updatedHospital.ct, 0);
    assert.strictEqual(partial.updatedHospital.icuBeds, 1);
    assert.strictEqual(partial.updatedHospital.erWaitMin, 40);
    assert.strictEqual(partial.updatedHospital.neuro, 1, 'Omitted NS token must preserve prior value');

    const afterHospitals = seedHospitals.map((h) => (h.id === 'AIIMS' ? partial.updatedHospital : h));
    const after = E.dispatch(
      { conscious: false, breathing: true, bleeding: true, highEnergy: true },
      { lat: 20.214, lon: 85.695 },
      afterHospitals,
      { rain: true, night: true },
      { nowTs: NOW, refId: '482' }
    );
    assert.notStrictEqual(after.primary.id, 'AIIMS', 'Ambulance must divert off AIIMS when CT0');

    // Invalid cases
    assert.strictEqual(S.parseHeartbeatSMS('BAD|AIIMS|CT0', seedHospitals, NOW).ok, false);
    assert.strictEqual(S.parseHeartbeatSMS('HB|UNKNOWN|CT0', seedHospitals, NOW).ok, false);
    assert.strictEqual(S.parseHeartbeatSMS('HB|AIIMS|ZZ99', seedHospitals, NOW).ok, false);
  });

  // 7. ACK parser & escalation timer
  await test('ACK tracker transitions SENT_UNCONFIRMED -> CONFIRMED and -> ESCALATED_UNCONFIRMED', async () => {
    const parsedAck = S.parseAckSMS('ACK|AIIMS|BAY2|CT-OK|#482');
    assert.strictEqual(parsedAck.ok, true);
    assert.strictEqual(parsedAck.refId, '482');
    assert.strictEqual(parsedAck.bay, 'BAY2');

    // Path A: Confirm before timeout
    const statesA = [];
    const tA = S.createAckTracker(
      { refId: '482', hospitalId: 'AIIMS', backupId: 'SCB', smsText: 'RT1|L1|...' },
      { timeoutMs: 200, onStateChange: (s) => statesA.push(s.status) }
    );
    tA.start();
    tA.confirm(parsedAck);
    assert.strictEqual(tA.getState().status, 'CONFIRMED');
    assert.ok(statesA.includes('SENT_UNCONFIRMED') && statesA.includes('CONFIRMED'));

    // Path B: Auto-escalate on no ACK
    const tB = S.createAckTracker(
      { refId: '483', hospitalId: 'AIIMS', backupId: 'SCB', smsText: 'RT1|L1|...' },
      { timeoutMs: 60 }
    );
    tB.start();
    await new Promise((r) => setTimeout(r, 110));
    assert.strictEqual(tB.getState().status, 'ESCALATED_UNCONFIRMED');
    assert.strictEqual(tB.getState().backupPinged, true);
  });

  // 8. Dead-Zone Outbox Queue FIFO
  await test('OutboxQueue buffers in Dead Zone and flushes FIFO on restore', () => {
    const mem = S.createMemoryStorage();
    const q = new S.OutboxQueue(mem, 'test_q');
    q.enqueue({ refId: '101', hospitalId: 'AIIMS', smsText: 'RT1|L1|20.20,85.64|28m|TO|CT,BLD|#101' });
    q.enqueue({ refId: '102', hospitalId: 'SCB', smsText: 'RT1|L2|20.20,85.64|35m|TO|CT,BLD|#102' });
    assert.strictEqual(q.size(), 2);

    const flushedRefs = [];
    const flushed = q.flush((item) => flushedRefs.push(item.refId));
    assert.strictEqual(flushed.length, 2);
    assert.deepStrictEqual(flushedRefs, ['101', '102']);
    assert.strictEqual(q.size(), 0);
  });

  // 9. Surge Mode (#4) 10-victim preset + edge cases
  await test('Surge Mode sorts L1->L2->L3, spreads load, and handles all CT=0 / all stale', () => {
    const victims = E.buildSurgeVictims({ L1: 2, L2: 4, L3: 4 });
    assert.strictEqual(victims.length, 10);
    const res = E.allocateSurge(victims, seedHospitals, { rain: true, night: true }, { nowTs: NOW });

    assert.strictEqual(res.rightTrauma.assignments[0].level, 'L1');
    assert.strictEqual(res.rightTrauma.assignments[1].level, 'L1');
    assert.strictEqual(res.rightTrauma.assignments[9].level, 'L3');

    const distinctHospitalsRT = new Set(res.rightTrauma.assignments.map((a) => a.hospitalId));
    assert.ok(distinctHospitalsRT.size >= 3, `Expected load spread across >=3 hospitals, got ${distinctHospitalsRT.size}`);
    assert.ok(res.rightTrauma.maxCtWaitMin < res.naive.maxCtWaitMin, 'RightTrauma must reduce peak ER wait');
    assert.ok(
      res.rightTrauma.withinGoldenHour >= res.naive.withinGoldenHour,
      'RightTrauma must keep >= victims inside Golden Hour'
    );

    // Edge case: All CT=0 & All Stale
    const broken = seedHospitals.map((h) =>
      Object.assign({}, h, { ct: 0, lastHeartbeatTs: new Date(NOW - 10 * 3600000).toISOString() })
    );
    const edge = E.allocateSurge(victims, broken, { rain: true, night: true }, { nowTs: NOW });
    assert.strictEqual(edge.rightTrauma.assignments.length, 10, 'Must still assign every victim without throwing');
    assert.ok(edge.edgeFlags.some((f) => f.startsWith('ALL_CT_OFFLINE')));
    assert.ok(edge.edgeFlags.some((f) => f.startsWith('ALL_STALE')));

    // Edge case: 0 victims
    const empty = E.allocateSurge([], seedHospitals, { rain: false, night: false }, { nowTs: NOW });
    assert.strictEqual(empty.victimCount, 0);
  });

  console.log(`\nALL ${passed} LOGA JS TESTS PASSED`);
})();
