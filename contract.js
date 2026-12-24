/* RightTrauma — Locked Shared Data Contract & Constants
 * Producers/Consumers: Loga (engine/sms/surge), Naresh (ui/triage), Lokesh (policy/coverage/benchmark)
 * Works in both browser (<script>) and Node.js (require).
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaContract = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONTRACT_VERSION = '1.0.0';

  // Speed multipliers (travelTime = baseTime / (rainMult * nightMult)).
  // IMPORTANT: < 1.0 means slower ambulance speed, therefore LONGER drive time.
  const ENV_CONSTANTS = Object.freeze({
    BASE_AMBULANCE_SPEED_KMPH: 52, // NH-16 average clear-day response speed (PoC assumption)
    ROAD_WINDING_FACTOR: 1.28, // Haversine -> highway road distance approximation
    NIGHT_SPEED_MULT: 0.86, // Page 4 & 5: Night reduces speed to 0.86x (~+16% drive time)
    MONSOON_SPEED_MULT: 0.78, // Page 4 & 5: Monsoon reduces speed to 0.78x (~+28% drive time)
    STABILIZE_FIRST_THRESHOLD_MIN: 40, // Trigger Stabilize-First CHC stopover when L1 ETA > 40 min
    GOLDEN_HOUR_MIN: 60,
    STABILIZE_STOPOVER_WAIT_MIN: 7, // PoC assumption: rapid airway/hemorrhage stabilization
    NAIVE_CLINIC_INTAKE_MIN: 22, // PoC assumption: wrong-door intake/paperwork delay
    NAIVE_RE_TRIAGE_MIN: 18, // PoC assumption: secondary ER re-triage delay
    DIRECT_ER_HANDOFF_MIN: 8, // PoC assumption: pre-alerted trauma bay handoff
  });

  // Freshness Decay tiers (Feature #2)
  const FRESHNESS_TIERS = Object.freeze({
    FRESH: Object.freeze({
      key: 'FRESH',
      label: 'Fresh',
      maxHours: 2,
      penaltyMin: 0,
      color: '#16a34a',
      badge: '<2h',
    }),
    AGING: Object.freeze({
      key: 'AGING',
      label: 'Aging',
      maxHours: 6,
      penaltyMin: 6,
      color: '#d97706',
      badge: '2-6h',
    }),
    STALE: Object.freeze({
      key: 'STALE',
      label: 'Stale',
      maxHours: Infinity,
      penaltyMin: 15,
      color: '#dc2626',
      badge: '>6h',
    }),
  });

  // Surge Mode defaults (Feature #4)
  const SURGE_DEFAULTS = Object.freeze({
    WAIT_INCREMENT_MIN: Object.freeze({ L1: 10, L2: 6, L3: 3 }),
    PRESET_COUNTS: Object.freeze({ L1: 2, L2: 4, L3: 4 }),
  });

  // SMS Wire Format Constants (Feature #1)
  // Outbound (<=160 chars): RT1|<LEVEL>|<LAT>,<LON>|<ETA>m|<MODE>|<TAGS>|#<REF>
  //   MODE: TO = Trauma-Only direct, SF = Stabilize-First stopover
  // Inbound Heartbeat (full or partial):
  //   HB|<HOSP_ID>|<TOKENS...>
  //   Tokens: CT0/CT1, NS0/NS1, BLD0/BLD1/BLD2, ICU0/ICU1 or ICU<n>, W<minutes>
  // Inbound ACK:
  //   ACK|<HOSP_ID>|<BAY>|<STATUS>|#<REF>
  const SMS_CONSTANTS = Object.freeze({
    MAX_CHARS: 160,
    ACK_DEMO_TIMEOUT_MS: 5000, // 5s accelerated demo escalation timer
    ACK_REAL_TIMEOUT_MS: 90000, // 90s real-world escalation timer
    SIGNAL_STATES: Object.freeze(['4G', '2G', 'DEAD_ZONE']),
    OUTBOX_STORAGE_KEY: 'righttrauma_sms_outbox_v1',
    HOSPITALS_STORAGE_KEY: 'righttrauma_hospitals_v1',
    SMS_LOG_STORAGE_KEY: 'righttrauma_sms_log_v1',
    DISPATCH_STORAGE_KEY: 'righttrauma_active_dispatch_v1',
  });

  // Default crash point on NH-16 (Khordha–Bhubaneswar monsoon-night stretch)
  const DEFAULT_CRASH_LOC = Object.freeze({
    lat: 20.1945,
    lon: 85.642,
    label: 'NH-16 near Khordha Bypass (km 374)',
  });

  // Deterministic scenario presets for reproducible demos
  const SCENARIO_PRESETS = Object.freeze([
    {
      id: 'ramesh_direct',
      label: 'Ramesh Crash — Direct L1',
      crashLoc: { lat: 20.214, lon: 85.695, label: 'NH-16 Jatni–AIIMS Stretch' },
      env: { rain: true, night: true },
      triage: {
        conscious: false,
        breathing: true,
        bleeding: true,
        highEnergy: true,
        uncertainInput: false,
        emt: { spine: false, pedPreg: false, pediatric: false, pregnant: false, unhelmeted2W: true, hr: null, sbp: null, shockIndex: null },
      },
    },
    {
      id: 'monsoon_stabilize',
      label: 'Monsoon-Night — Stabilize-First',
      crashLoc: { lat: 20.145, lon: 85.552, label: 'NH-16 West of Khordha (Remote)' },
      env: { rain: true, night: true },
      triage: {
        conscious: false,
        breathing: true,
        bleeding: true,
        highEnergy: true,
        uncertainInput: false,
        emt: { spine: true, pedPreg: false, pediatric: false, pregnant: false, unhelmeted2W: true, hr: 120, sbp: 100, shockIndex: 1.2 },
      },
    },
    {
      id: 'bystander_unsure',
      label: 'Uncertain Bystander (10s Default)',
      crashLoc: { lat: 20.225, lon: 85.72, label: 'NH-16 Tomando Junction' },
      env: { rain: false, night: true },
      triage: {
        conscious: true,
        breathing: true,
        bleeding: false,
        highEnergy: false,
        uncertainInput: true,
        emt: { spine: false, pedPreg: false, pediatric: false, pregnant: false, unhelmeted2W: false, hr: null, sbp: null, shockIndex: null },
      },
    },
  ]);

  // Locked triageInput schema helper
  function createDefaultTriageInput(overrides) {
    const src = overrides || {};
    const emtSrc = src.emt || {};
    const hr = Number.isFinite(Number(emtSrc.hr)) && Number(emtSrc.hr) > 0 ? Number(emtSrc.hr) : null;
    const sbp = Number.isFinite(Number(emtSrc.sbp)) && Number(emtSrc.sbp) > 0 ? Number(emtSrc.sbp) : null;
    const shockIndex = hr && sbp ? Math.round((hr / sbp) * 100) / 100 : null;
    const pediatric = Boolean(emtSrc.pediatric);
    const pregnant = Boolean(emtSrc.pregnant);
    return {
      conscious: src.conscious !== undefined ? Boolean(src.conscious) : true,
      breathing: src.breathing !== undefined ? Boolean(src.breathing) : true,
      bleeding: Boolean(src.bleeding),
      highEnergy: Boolean(src.highEnergy),
      uncertainInput: Boolean(src.uncertainInput),
      emt: {
        spine: Boolean(emtSrc.spine),
        pedPreg: Boolean(emtSrc.pedPreg || pediatric || pregnant),
        pediatric,
        pregnant,
        unhelmeted2W: Boolean(emtSrc.unhelmeted2W),
        hr,
        sbp,
        shockIndex,
      },
    };
  }

  // Deterministic PRNG (Mulberry32) for reproducible seeds across UI & benchmarks
  function createSeededRandom(seedInput) {
    let seed = Number(seedInput);
    if (!Number.isFinite(seed)) {
      const str = String(seedInput || '20261226');
      seed = 0;
      for (let i = 0; i < str.length; i++) {
        seed = (seed * 31 + str.charCodeAt(i)) >>> 0;
      }
    }
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Seeded refId generator (#482 style)
  function generateRefId(rng) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    return String(100 + Math.floor(fn() * 900));
  }

  // Materialize seed hospitals with ISO lastHeartbeatTs relative to `nowTs`
  function hydrateSeedHospitals(rawHospitals, nowTs) {
    const now = Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now();
    return (rawHospitals || []).map((h) => {
      const copy = Object.assign({}, h);
      if (!copy.lastHeartbeatTs) {
        const offsetH = Number.isFinite(Number(copy.heartbeatOffsetHours)) ? Number(copy.heartbeatOffsetHours) : 1;
        copy.lastHeartbeatTs = new Date(now - offsetH * 3600 * 1000).toISOString();
      }
      return copy;
    });
  }

  const POC_ASSUMPTIONS = Object.freeze([
    'Hospital capacities, ER waits & heartbeat ages are modeled PoC seed data along NH-16.',
    'Night (0.86x) and Monsoon (0.78x) are speed multipliers; combined drive time increases ~1.49x.',
    'Intake (22m), stabilization stopover (7m), ER handoff (8m), and re-triage (18m) are modeled PoC assumptions.',
    'External scheme references (TPL, PM-RAHAT, Rah-Veer §134A, eDAR) are schema-ready PoC exports, not live government APIs.',
    'Shock Index (SI = HR/SBP > 0.9) uses an adult baseline; pediatric thresholds require clinical review.',
  ]);

  return {
    CONTRACT_VERSION,
    ENV_CONSTANTS,
    FRESHNESS_TIERS,
    SURGE_DEFAULTS,
    SMS_CONSTANTS,
    DEFAULT_CRASH_LOC,
    SCENARIO_PRESETS,
    POC_ASSUMPTIONS,
    createDefaultTriageInput,
    createSeededRandom,
    generateRefId,
    hydrateSeedHospitals,
  };
});
