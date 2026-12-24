/* Full-Project Automated Tests — Naresh (#5, #6, #7) + Lokesh (#3, #8, #9)
 * Run: node tests/test_full.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const C = require('../contract.js');
const E = require('../engine.js');
const S = require('../sms.js');
const T = require('../triage.js');
const P = require('../policy.js');
const G = require('../coverage.js');
const B = require('../benchmarks_ui.js');

const rawSeed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'hospitals.json'), 'utf8'));
const benchJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'benchmark_results.json'), 'utf8'));
const NOW = Date.parse('2026-12-23T10:00:00.000Z');
const hospitals = C.hydrateSeedHospitals(rawSeed, NOW);

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`PASS  ${name}`);
  passed++;
}

// #5 Waterfall Bar HTML
test('Waterfall bar renders Naive vs RightTrauma and flips for Stabilize-First', () => {
  const direct = E.dispatch(C.SCENARIO_PRESETS[0].triage, C.SCENARIO_PRESETS[0].crashLoc, hospitals, { rain: true, night: true }, { nowTs: NOW, refId: '482' });
  const htmlDirect = T.renderWaterfallHtml(direct, 'en');
  assert.ok(htmlDirect.includes('60-MINUTE SAFE LIMIT'));
  assert.ok(htmlDirect.includes('Clinic wait and transfer times are sample estimates.'));

  const remote = E.dispatch(C.SCENARIO_PRESETS[0].triage, { lat: 20.125, lon: 85.485 }, hospitals, { rain: true, night: true }, { nowTs: NOW, refId: '483' });
  assert.strictEqual(remote.mode, 'STABILIZE_FIRST');
  const htmlStab = T.renderWaterfallHtml(remote, 'or');
  assert.ok(htmlStab.includes('Quick stop'));
  assert.ok(htmlStab.includes('First aid'));
});

// #6 EN / Odia dictionary & pictograms
test('EN / Odia I18N covers core triage questions and pictograms', () => {
  assert.ok(T.I18N.or.qConscious && T.I18N.or.qBreathing && T.I18N.or.qBleeding);
  assert.ok(T.PICTOGRAMS.conscious.includes('<svg'));
  assert.ok(T.PICTOGRAMS.breathing.includes('<svg'));
  assert.ok(T.PICTOGRAMS.bleeding.includes('<svg'));
  assert.ok(T.PICTOGRAMS.highEnergy.includes('<svg'));
});

// #7 Shock Index > 0.9 occult bleeding detector
test('Shock Index flags >0.9 and upgrades triage level', () => {
  const siOk = T.computeShockIndex(80, 120);
  const siHigh = T.computeShockIndex(120, 100);
  assert.strictEqual(siOk.alert, false);
  assert.strictEqual(siHigh.alert, true);
  assert.strictEqual(siHigh.value, 1.2);
  assert.strictEqual(siHigh.severity, 'CRITICAL');

  const d = E.dispatch(
    { conscious: true, breathing: true, bleeding: false, highEnergy: false, emt: { hr: 120, sbp: 100 } },
    C.DEFAULT_CRASH_LOC,
    hospitals,
    { rain: false, night: false },
    { nowTs: NOW, refId: '701' }
  );
  d.smsText = S.encodeOutboundSMS(d);
  assert.strictEqual(d.level, 'L1');
  assert.ok(d.smsText.includes('SI+'));
  assert.ok(d.smsText.length <= 160);
});

// #3 Policy Packet (TPL, PM-RAHAT, Rah-Veer §134A, eDAR JSON)
test('Policy Packet outputs schema-ready PoC export with all required schemes', () => {
  const ti = C.createDefaultTriageInput(C.SCENARIO_PRESETS[0].triage);
  const d = E.dispatch(ti, C.SCENARIO_PRESETS[0].crashLoc, hospitals, { rain: true, night: true }, { nowTs: NOW, refId: '482' });
  d.smsText = S.encodeOutboundSMS(d);
  const pkt = P.buildPolicyPacket(d, ti, []);

  assert.ok(pkt.poCDisclaimer.toLowerCase().includes('demo preview'));
  assert.strictEqual(pkt.pmRahatEligible, true);
  assert.ok(pkt.pmRahatNotice.coverageLimit.includes('1.5 lakh'));
  assert.strictEqual(pkt.rahVeerTicket.anonymousFirst, true);
  assert.ok(pkt.rahVeerTicket.rewardScheme.includes('25,000'));
  assert.strictEqual(pkt.edarJson.caseReference, '#482');
  assert.strictEqual(pkt.edarJson.pmRahatCashlessFlag, true);

  const modalHtml = P.renderPolicyModalHtml(pkt);
  assert.ok(modalHtml.includes('PM-RAHAT') && modalHtml.includes('Rah-Veer') && modalHtml.includes('eDAR'));
});

// #8 Monsoon-Night Coverage Gap Map
test('Coverage Gap Map samples 35 points and what-if interventions close gap', () => {
  const base = G.analyzeCorridor(hospitals, { rain: true, night: true }, { sampleCount: 35 });
  assert.strictEqual(base.segments.length, 35);
  assert.ok(base.counts.green + base.counts.amber + base.counts.red === 35);

  const improved = G.analyzeCorridor(hospitals, { rain: true, night: true }, { sampleCount: 35, repositionAls: true, addChcBlood: true });
  assert.ok(improved.km.red <= base.km.red, 'Interventions must not worsen red gap');
  const rec = G.buildCmoRecommendation(base, improved, { repositionAls: true, addChcBlood: true });
  assert.ok(rec.length > 20);
  const svg = G.renderGapSvg(base);
  assert.ok(svg.includes('<svg') && svg.includes('AIIMS BBSR'));
});

// #9 Seed URL roundtrip & Benchmark SVG
test('Seed URL parses cleanly and Benchmark failure SVG renders from real JSON', () => {
  const parsed = B.parseSeedParams('?seed=20261226&rain=1&night=1&stale=0.25&lang=or&dz=1&tab=coverage');
  assert.strictEqual(parsed.seed, '20261226');
  assert.strictEqual(parsed.rain, true);
  assert.strictEqual(parsed.night, true);
  assert.strictEqual(parsed.staleRate, 0.25);
  assert.strictEqual(parsed.lang, 'or');
  assert.strictEqual(parsed.deadZone, true);
  assert.strictEqual(parsed.tab, 'coverage');

  const url = B.buildReplayUrl(parsed);
  assert.ok(url.includes('seed=20261226') && url.includes('lang=or'));

  assert.strictEqual(benchJson.runs, 1000);
  assert.ok(benchJson.policies.right_trauma.goldenHourPct > benchJson.policies.naive_nearest.goldenHourPct);
  const svg = B.renderFailureCurveSvg(benchJson);
  assert.ok(svg.includes('<svg') && svg.includes('Old Hospital Info'));
});

console.log(`\nALL ${passed} NARESH + LOKESH FULL-PROJECT TESTS PASSED`);
