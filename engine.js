/* RightTrauma — Core Deterministic Routing, Freshness Decay & Surge Engine (Loga)
 * Features owned:
 *   #2 Freshness Decay Score (quantified staleness penalty + EMT warning)
 *   #4 Mass-Casualty / Multi-Victim Surge Mode (greedy load balancer)
 * Also provides shared deterministic triage classification & dispatchResult generation.
 */
(function (root, factory) {
  const contract =
    typeof module === 'object' && module.exports
      ? require('./contract.js')
      : root.RightTraumaContract;
  const exported = factory(contract);
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaEngine = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const { ENV_CONSTANTS, FRESHNESS_TIERS, SURGE_DEFAULTS, POC_ASSUMPTIONS } = C;

  // Great-circle distance in km (Haversine)
  function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const s =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  // Feature #2: Freshness Decay Score
  // Tiers: Fresh (<2h, Green, +0m) | Aging (2-6h, Amber, +6m) | Stale (>6h, Red, +15m)
  function computeFreshness(lastHeartbeatTs, nowTs) {
    const now = Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now();
    const parsed = lastHeartbeatTs ? Date.parse(lastHeartbeatTs) : NaN;
    if (!Number.isFinite(parsed)) {
      return {
        tier: FRESHNESS_TIERS.STALE.key,
        label: FRESHNESS_TIERS.STALE.label,
        color: FRESHNESS_TIERS.STALE.color,
        stalenessPenalty: FRESHNESS_TIERS.STALE.penaltyMin,
        ageHours: Infinity,
        ageText: 'unknown',
      };
    }
    const ageMs = Math.max(0, now - parsed);
    const ageHours = Math.round((ageMs / 3600000) * 10) / 10;
    let tierObj = FRESHNESS_TIERS.STALE;
    if (ageHours < FRESHNESS_TIERS.FRESH.maxHours) {
      tierObj = FRESHNESS_TIERS.FRESH;
    } else if (ageHours <= FRESHNESS_TIERS.AGING.maxHours) {
      tierObj = FRESHNESS_TIERS.AGING;
    }
    const ageText =
      ageHours < 1
        ? `${Math.max(1, Math.round(ageMs / 60000))}m`
        : `${ageHours.toFixed(1).replace(/\.0$/, '')}h`;
    return {
      tier: tierObj.key,
      label: tierObj.label,
      color: tierObj.color,
      stalenessPenalty: tierObj.penaltyMin,
      ageHours,
      ageText,
    };
  }

  // Enrich a hospital record with freshness fields required by the locked contract
  function enrichHospital(hospital, nowTs) {
    const f = computeFreshness(hospital.lastHeartbeatTs, nowTs);
    return Object.assign({}, hospital, {
      freshnessTier: f.tier,
      freshnessLabel: f.label,
      freshnessColor: f.color,
      stalenessPenalty: f.stalenessPenalty,
      heartbeatAgeHours: f.ageHours,
      heartbeatAgeText: f.ageText,
    });
  }

  // Effective highway drive time in minutes.
  // Night (0.86x) and Monsoon (0.78x) reduce SPEED, so drive time = roadKm / effectiveSpeed.
  function computeEffectiveDriveTime(straightKm, env) {
    const e = env || {};
    const roadKm = Math.max(0.5, straightKm * ENV_CONSTANTS.ROAD_WINDING_FACTOR);
    let speedMult = 1.0;
    if (e.night) speedMult *= ENV_CONSTANTS.NIGHT_SPEED_MULT;
    if (e.rain) speedMult *= ENV_CONSTANTS.MONSOON_SPEED_MULT;
    const effectiveSpeedKmph = ENV_CONSTANTS.BASE_AMBULANCE_SPEED_KMPH * speedMult;
    const driveMin = Math.max(2, Math.round((roadKm / effectiveSpeedKmph) * 60));
    return {
      roadKm: Math.round(roadKm * 10) / 10,
      speedMult: Math.round(speedMult * 1000) / 1000,
      driveMin,
    };
  }

  // Deterministic DiversionRisk penalty (minutes equivalent)
  // Accounts for fragile capacity: scarce ICU beds, low blood stock, missing neuro backup, or high ER congestion.
  function computeDiversionRisk(hospital, requiredCaps) {
    const req = requiredCaps || [];
    let risk = 0;
    const reasons = [];

    if (hospital.icuBeds === 0) {
      risk += req.includes('ICU') ? 10 : 4;
      reasons.push('0 ICU beds');
    } else if (hospital.icuBeds === 1) {
      risk += 5;
      reasons.push('Only 1 ICU bed');
    }

    if (hospital.blood === 0) {
      risk += req.includes('BLD') ? 12 : 3;
      reasons.push('No blood stock');
    } else if (hospital.blood === 1 && req.includes('BLD')) {
      risk += 4;
      reasons.push('Low blood stock');
    }

    if (hospital.erWaitMin >= 30) {
      risk += 6;
      reasons.push(`High ER wait (${hospital.erWaitMin}m)`);
    } else if (hospital.erWaitMin >= 22) {
      risk += 3;
      reasons.push(`Elevated ER wait (${hospital.erWaitMin}m)`);
    }

    if (hospital.recentDiversionFlag) {
      risk += 8;
      reasons.push('Recent flap/diversion');
    }

    return { penalty: risk, reasons };
  }

  // Deterministic triage classification (no LLM, 100% explainable & offline)
  function classifyTriage(rawInput) {
    const input = C.createDefaultTriageInput(rawInput);
    const emt = input.emt;
    const tags = [];
    const requiredCaps = [];
    const reasons = [];

    let level = 'L3';

    // Core red-flag L1 triggers
    if (!input.conscious || !input.breathing) {
      level = 'L1';
      reasons.push(!input.conscious ? 'Unconscious / altered mental status' : 'Airway / breathing compromised');
    }

    // Heavy bleeding or high-energy mechanism
    if (input.bleeding) {
      if (level === 'L3') level = 'L2';
      if (input.highEnergy || !input.conscious) level = 'L1';
      reasons.push('Heavy bleeding');
    }
    if (input.highEnergy && level === 'L3') {
      level = 'L2';
      reasons.push('High-energy crash mechanism');
    }

    // EMT clinical modifiers
    if (emt.unhelmeted2W) {
      if (level === 'L3') level = 'L2';
      tags.push('UNH');
      reasons.push('Unhelmeted 2W / high TBI risk');
    }
    if (emt.spine) {
      if (level === 'L3') level = 'L2';
      tags.push('SPN');
      reasons.push('Suspected spine/neck injury (rigid board)');
    }
    if (emt.pediatric) {
      tags.push('PED');
      requiredCaps.push('PICU');
      reasons.push('Pediatric (<12 yr)');
    }
    if (emt.pregnant) {
      tags.push('OB');
      requiredCaps.push('OB');
      reasons.push('Pregnant patient');
    }
    if (emt.pediatric || emt.pregnant) {
      if (level === 'L3') level = 'L2';
    }

    // Occult bleeding detector: Shock Index = HR / SBP > 0.9
    if (emt.shockIndex !== null && emt.shockIndex > 0.9) {
      tags.push('SI+');
      if (emt.shockIndex >= 1.2) {
        level = 'L1';
      } else if (level === 'L3') {
        level = 'L2';
      }
      reasons.push(`Shock Index ${emt.shockIndex.toFixed(2)} > 0.9 (occult bleed alert)`);
    }

    // 10-second panic safety rule: uncertain input defaults conservatively to L2 minimum
    if (input.uncertainInput) {
      tags.push('UNC');
      if (level === 'L3') level = 'L2';
      reasons.push('Uncertain / unanswered — safe over-triage to L2 min');
    }

    // Capability requirements by triage level
    if (level === 'L1') {
      requiredCaps.push('CT', 'NS', 'BLD', 'ICU');
    } else if (level === 'L2') {
      requiredCaps.push('CT', 'BLD');
    }

    const uniqueCaps = Array.from(new Set(requiredCaps));
    return {
      level,
      requiredCaps: uniqueCaps,
      tags: Array.from(new Set(tags)),
      reasons,
      input,
    };
  }

  function hasCapability(hospital, cap) {
    switch (cap) {
      case 'CT': return Number(hospital.ct) > 0;
      case 'NS': return Number(hospital.neuro) > 0;
      case 'BLD': return Number(hospital.blood) > 0;
      case 'ICU': return Number(hospital.icuBeds) > 0;
      case 'PICU': return Number(hospital.picu) > 0;
      case 'OB': return Number(hospital.obReady) > 0;
      default: return true;
    }
  }

  // Score a single hospital using the locked formula:
  // EffectiveScore = DriveTime(rain, night) + ERWait + StalenessPenalty + DiversionRisk
  function scoreHospital(hospitalRaw, crashLoc, triageObj, env, nowTs) {
    const h = enrichHospital(hospitalRaw, nowTs);
    const straightKm = haversineKm(crashLoc, h);
    const drive = computeEffectiveDriveTime(straightKm, env);
    const missingCaps = (triageObj.requiredCaps || []).filter((c) => !hasCapability(h, c));
    const eligible = missingCaps.length === 0;
    const divRisk = computeDiversionRisk(h, triageObj.requiredCaps);
    const erWaitMin = Math.max(0, Number(h.erWaitMin) || 0);
    const effectiveScore = Math.round(
      drive.driveMin + erWaitMin + h.stalenessPenalty + divRisk.penalty
    );

    const warnings = [];
    if (h.freshnessTier === 'STALE') {
      warnings.push(
        `CT status ${h.heartbeatAgeText} old — call before bypassing CHC.`
      );
    } else if (h.freshnessTier === 'AGING') {
      warnings.push(
        `Heartbeat ${h.heartbeatAgeText} old (+${h.stalenessPenalty}m staleness penalty).`
      );
    }
    if (!eligible) {
      warnings.push(`Missing required: ${missingCaps.join(', ')}`);
    }

    return {
      hospital: h,
      id: h.id,
      name: h.name,
      shortName: h.shortName || h.name,
      tpl: h.tpl,
      straightKm: Math.round(straightKm * 10) / 10,
      roadKm: drive.roadKm,
      driveMin: drive.driveMin,
      erWaitMin,
      stalenessPenalty: h.stalenessPenalty,
      freshnessTier: h.freshnessTier,
      heartbeatAgeText: h.heartbeatAgeText,
      diversionRisk: divRisk.penalty,
      diversionReasons: divRisk.reasons,
      effectiveScore,
      eligible,
      missingCaps,
      warnings,
    };
  }

  // Pick the nearest stabilization unit (preferring CHC/L3 or L2 with blood/open status)
  function pickStabilizeStopover(crashLoc, hospitals, env, nowTs, excludeId) {
    const candidates = hospitals
      .filter((h) => h.id !== excludeId)
      .map((h) => {
        const eh = enrichHospital(h, nowTs);
        const drive = computeEffectiveDriveTime(haversineKm(crashLoc, eh), env);
        // Prefer nearby CHCs / L2s with minimal ER wait and fresh data
        const stabScore =
          drive.driveMin + Math.min(eh.erWaitMin, 15) * 0.4 + eh.stalenessPenalty * 0.3 - (eh.blood > 0 ? 2 : 0);
        return {
          hospital: eh,
          driveMin: drive.driveMin,
          roadKm: drive.roadKm,
          stabScore,
        };
      })
      .sort((a, b) => a.stabScore - b.stabScore);
    return candidates[0] || null;
  }

  // Primary Dispatch Function -> returns locked dispatchResult contract
  function dispatch(rawTriage, crashLoc, hospitals, env, opts) {
    const options = opts || {};
    const nowTs = Number.isFinite(Number(options.nowTs)) ? Number(options.nowTs) : Date.now();
    const envNorm = { rain: Boolean(env && env.rain), night: Boolean(env && env.night) };
    const loc = crashLoc || C.DEFAULT_CRASH_LOC;
    const refId = String(options.refId || C.generateRefId(options.rng)).replace(/^#/, '');
    const triage = classifyTriage(rawTriage);

    // Score every hospital
    const scored = (hospitals || [])
      .map((h) => scoreHospital(h, loc, triage, envNorm, nowTs))
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        return a.effectiveScore - b.effectiveScore;
      });

    // If no hospital has full L1 caps (e.g., all CT=0), try soft fallback: has CT, else best available
    let primaryCandidate = scored.find((s) => s.eligible) || null;
    let fallbackReason = null;
    if (!primaryCandidate) {
      const ctBackup = scored.find((s) => s.hospital.ct > 0);
      primaryCandidate = ctBackup || scored[0] || null;
      fallbackReason = ctBackup
        ? `No hospital meets all [${triage.requiredCaps.join(',')}] caps — routed to best CT-capable center.`
        : `CRITICAL: No CT-capable hospital active — routed to nearest stabilization node.`;
    }

    // Keep Hospital #2 warm for ACK auto-escalation
    const backupCandidate =
      scored.find((s) => primaryCandidate && s.id !== primaryCandidate.id && s.eligible) ||
      scored.find((s) => primaryCandidate && s.id !== primaryCandidate.id) ||
      null;

    // Decide DIRECT vs STABILIZE_FIRST
    // Trigger STABILIZE_FIRST when L1/L2 ETA to definitive center exceeds 40 min OR no active CT center exists.
    let mode = 'DIRECT';
    let stopover = null;
    let stopoverDriveMin = 0;
    let stopoverWaitMin = 0;
    let transferDriveMin = 0;

    const needsStabilize =
      primaryCandidate &&
      ((primaryCandidate.driveMin > ENV_CONSTANTS.STABILIZE_FIRST_THRESHOLD_MIN &&
        (triage.level === 'L1' || triage.level === 'L2')) ||
        (triage.level === 'L1' && primaryCandidate.hospital.ct === 0));

    if (needsStabilize) {
      const st = pickStabilizeStopover(loc, hospitals, envNorm, nowTs, primaryCandidate.id);
      if (st && st.driveMin < primaryCandidate.driveMin) {
        mode = 'STABILIZE_FIRST';
        stopover = {
          id: st.hospital.id,
          name: st.hospital.name,
          shortName: st.hospital.shortName || st.hospital.name,
          tpl: st.hospital.tpl,
          lat: st.hospital.lat,
          lon: st.hospital.lon,
          driveMin: st.driveMin,
          waitMin: ENV_CONSTANTS.STABILIZE_STOPOVER_WAIT_MIN,
        };
        stopoverDriveMin = st.driveMin;
        stopoverWaitMin = ENV_CONSTANTS.STABILIZE_STOPOVER_WAIT_MIN;
        transferDriveMin = computeEffectiveDriveTime(
          haversineKm(st.hospital, primaryCandidate.hospital),
          envNorm
        ).driveMin;
      }
    }

    // Compute total RightTrauma ETA (arrival at definitive bay + ER handoff)
    const driveTotal =
      mode === 'STABILIZE_FIRST'
        ? stopoverDriveMin + transferDriveMin
        : primaryCandidate
        ? primaryCandidate.driveMin
        : 0;
    const waitTotal =
      mode === 'STABILIZE_FIRST'
        ? stopoverWaitMin + ENV_CONSTANTS.DIRECT_ER_HANDOFF_MIN
        : ENV_CONSTANTS.DIRECT_ER_HANDOFF_MIN;
    const totalMin = driveTotal + waitTotal;

    // Naive "Nearest Hospital" baseline (for Waterfall Bar comparison)
    const byDistance = scored
      .slice()
      .sort((a, b) => a.driveMin - b.driveMin);
    const naiveNearest = byDistance[0] || null;
    let naiveTotalMin = totalMin;
    let naiveBreakdown = {
      nearestName: naiveNearest ? naiveNearest.shortName : 'Nearest Clinic',
      driveToClinicMin: naiveNearest ? naiveNearest.driveMin : 10,
      intakeMin: 0,
      secondTransferMin: 0,
      reTriageMin: 0,
      wrongDoor: false,
    };

    if (
      naiveNearest &&
      primaryCandidate &&
      (naiveNearest.id !== primaryCandidate.id || !naiveNearest.eligible)
    ) {
      const xfer = computeEffectiveDriveTime(
        haversineKm(naiveNearest.hospital, primaryCandidate.hospital),
        envNorm
      ).driveMin;
      naiveBreakdown = {
        nearestName: naiveNearest.shortName,
        driveToClinicMin: naiveNearest.driveMin,
        intakeMin: ENV_CONSTANTS.NAIVE_CLINIC_INTAKE_MIN,
        secondTransferMin: xfer,
        reTriageMin: ENV_CONSTANTS.NAIVE_RE_TRIAGE_MIN,
        wrongDoor: true,
      };
      naiveTotalMin =
        naiveNearest.driveMin +
        ENV_CONSTANTS.NAIVE_CLINIC_INTAKE_MIN +
        xfer +
        ENV_CONSTANTS.NAIVE_RE_TRIAGE_MIN;
    } else if (naiveNearest) {
      naiveBreakdown.intakeMin = ENV_CONSTANTS.DIRECT_ER_HANDOFF_MIN;
      naiveTotalMin = naiveNearest.driveMin + ENV_CONSTANTS.DIRECT_ER_HANDOFF_MIN;
    }

    // Aggregate warnings
    const warnings = [];
    if (fallbackReason) warnings.push(fallbackReason);
    if (primaryCandidate && primaryCandidate.freshnessTier === 'STALE') {
      warnings.push(
        `CT status ${primaryCandidate.heartbeatAgeText} old — call before bypassing CHC.`
      );
    } else if (primaryCandidate && primaryCandidate.freshnessTier === 'AGING') {
      warnings.push(
        `${primaryCandidate.shortName} heartbeat ${primaryCandidate.heartbeatAgeText} old (+${primaryCandidate.stalenessPenalty}m penalty).`
      );
    }
    if (mode === 'STABILIZE_FIRST' && stopover) {
      warnings.push(
        `L1 ETA >${ENV_CONSTANTS.STABILIZE_FIRST_THRESHOLD_MIN}m: Stabilize-First stopover at ${stopover.shortName} (${stopover.driveMin}m) before transfer.`
      );
    }
    if (triage.input.emt.shockIndex !== null && triage.input.emt.shockIndex > 0.9) {
      warnings.push(
        `Occult bleed alert: Shock Index ${triage.input.emt.shockIndex.toFixed(2)} > 0.9.`
      );
    }
    if (triage.input.uncertainInput) {
      warnings.push('Uncertain caller input — conservatively upgraded to L2 minimum.');
    }

    // Assemble locked dispatchResult
    const result = {
      refId,
      timestamp: new Date(nowTs).toISOString(),
      crashLoc: loc,
      env: envNorm,
      level: triage.level,
      triageReasons: triage.reasons,
      requiredCaps: triage.requiredCaps,
      modifierTags: triage.tags,
      mode,
      primary: primaryCandidate ? primaryCandidate.hospital : null,
      primaryScore: primaryCandidate,
      backup: backupCandidate ? backupCandidate.hospital : null,
      backupScore: backupCandidate,
      stopover,
      breakdown: {
        drive: primaryCandidate ? primaryCandidate.driveMin : 0,
        wait: primaryCandidate ? primaryCandidate.erWaitMin : 0,
        stale: primaryCandidate ? primaryCandidate.stalenessPenalty : 0,
        divert: primaryCandidate ? primaryCandidate.diversionRisk : 0,
        stopoverDrive: stopoverDriveMin,
        stopoverWait: stopoverWaitMin,
        transferDrive: transferDriveMin,
        erHandoff: ENV_CONSTANTS.DIRECT_ER_HANDOFF_MIN,
        effectiveScore: primaryCandidate ? primaryCandidate.effectiveScore : 0,
      },
      totalMin,
      naiveTotalMin,
      naiveBreakdown,
      goldenHourMarginMin: ENV_CONSTANTS.GOLDEN_HOUR_MIN - totalMin,
      minutesSavedVsNaive: naiveTotalMin - totalMin,
      withinGoldenHour: totalMin <= ENV_CONSTANTS.GOLDEN_HOUR_MIN,
      warnings,
      smsText: '', // Populated by sms.js encodeOutboundSMS (or fallback below)
      ackStatus: 'PENDING',
      rankedCandidates: scored,
      poCAssumptions: POC_ASSUMPTIONS,
    };

    return result;
  }

  // Feature #4: Mass-Casualty / Multi-Victim Surge Mode (NH-16 Bus Crash)
  // Generates deterministic victim array from counts { L1, L2, L3 }
  function buildSurgeVictims(counts) {
    const c = counts || SURGE_DEFAULTS.PRESET_COUNTS;
    const victims = [];
    let idx = 1;
    for (const lvl of ['L1', 'L2', 'L3']) {
      const n = Math.max(0, Math.floor(Number(c[lvl]) || 0));
      for (let i = 0; i < n; i++) {
        victims.push({
          victimId: `V${String(idx).padStart(2, '0')}`,
          level: lvl,
          requiredCaps:
            lvl === 'L1' ? ['CT', 'NS', 'BLD', 'ICU'] : lvl === 'L2' ? ['CT', 'BLD'] : [],
        });
        idx++;
      }
    }
    return victims;
  }

  // Deterministic greedy surge allocator comparing Naive ("All to Nearest L1") vs RightTrauma Load-Balanced.
  function allocateSurge(victimsInput, hospitalsInput, env, opts) {
    const options = opts || {};
    const nowTs = Number.isFinite(Number(options.nowTs)) ? Number(options.nowTs) : Date.now();
    const envNorm = { rain: Boolean(env && env.rain), night: Boolean(env && env.night) };
    const loc = options.crashLoc || C.DEFAULT_CRASH_LOC;
    const waitsInc = options.waitIncrementMin || SURGE_DEFAULTS.WAIT_INCREMENT_MIN;

    const victims = Array.isArray(victimsInput)
      ? victimsInput.slice()
      : buildSurgeVictims(victimsInput);

    // Sort most severe first: L1 -> L2 -> L3
    const severityOrder = { L1: 0, L2: 1, L3: 2 };
    victims.sort((a, b) => (severityOrder[a.level] ?? 9) - (severityOrder[b.level] ?? 9));

    const cloneHospitals = (arr) => arr.map((h) => enrichHospital(Object.assign({}, h), nowTs));
    const baseHospitals = cloneHospitals(hospitalsInput || []);

    if (victims.length === 0 || baseHospitals.length === 0) {
      return {
        victimCount: victims.length,
        env: envNorm,
        crashLoc: loc,
        naive: { totalVictims: victims.length, withinGoldenHour: 0, breachedGoldenHour: 0, maxTotalMin: 0, medianTotalMin: 0, maxCtWaitMin: 0, assignments: [], hospitalLoads: [] },
        rightTrauma: { totalVictims: victims.length, withinGoldenHour: 0, breachedGoldenHour: 0, maxTotalMin: 0, medianTotalMin: 0, maxCtWaitMin: 0, assignments: [], hospitalLoads: [] },
        deltaGoldenHourSaved: 0,
        deltaMaxWaitReductionMin: 0,
        edgeFlags: [],
      };
    }

    const edgeFlags = [];
    if (baseHospitals.every((h) => h.ct === 0)) {
      edgeFlags.push('ALL_CT_OFFLINE: No hospital has active CT — falling back to stabilization distribution.');
    }
    if (baseHospitals.every((h) => h.freshnessTier === 'STALE')) {
      edgeFlags.push('ALL_STALE: All hospital heartbeats >6h old — +15m penalty applied uniformly.');
    }

    // --- Helper for stats ---
    function summarize(assignments, simHospitals) {
      const totals = assignments.map((a) => a.totalMin).sort((a, b) => a - b);
      const mid = Math.floor(totals.length / 2);
      const median =
        totals.length === 0
          ? 0
          : totals.length % 2 === 1
          ? totals[mid]
          : Math.round((totals[mid - 1] + totals[mid]) / 2);
      const within = assignments.filter((a) => a.totalMin <= ENV_CONSTANTS.GOLDEN_HOUR_MIN).length;
      const maxTotal = totals.length ? totals[totals.length - 1] : 0;
      const maxWait = simHospitals.reduce((m, h) => Math.max(m, h.erWaitMin), 0);
      const hospitalLoads = simHospitals
        .map((h) => {
          const rows = assignments.filter((a) => a.hospitalId === h.id);
          return {
            id: h.id,
            shortName: h.shortName || h.name,
            tpl: h.tpl,
            ct: h.ct,
            freshnessTier: h.freshnessTier,
            assignedCount: rows.length,
            l1: rows.filter((r) => r.level === 'L1').length,
            l2: rows.filter((r) => r.level === 'L2').length,
            l3: rows.filter((r) => r.level === 'L3').length,
            finalErWaitMin: h.erWaitMin,
            initialErWaitMin: (baseHospitals.find((b) => b.id === h.id) || {}).erWaitMin || 0,
            withinGoldenHour: rows.filter((r) => r.totalMin <= ENV_CONSTANTS.GOLDEN_HOUR_MIN).length,
          };
        })
        .sort((a, b) => b.assignedCount - a.assignedCount || a.tpl.localeCompare(b.tpl));

      return {
        totalVictims: assignments.length,
        withinGoldenHour: within,
        breachedGoldenHour: assignments.length - within,
        goldenHourPct: assignments.length ? Math.round((within / assignments.length) * 100) : 0,
        maxTotalMin: maxTotal,
        medianTotalMin: median,
        maxCtWaitMin: maxWait,
        assignments,
        hospitalLoads,
      };
    }

    // --- 1. NAIVE: "All to Nearest L1" ---
    const naiveHospitals = cloneHospitals(hospitalsInput);
    const l1ByDist = naiveHospitals
      .filter((h) => h.tpl === 'L1')
      .map((h) => ({ h, d: computeEffectiveDriveTime(haversineKm(loc, h), envNorm).driveMin }))
      .sort((a, b) => a.d - b.d);
    const fallbackNearest = naiveHospitals
      .map((h) => ({ h, d: computeEffectiveDriveTime(haversineKm(loc, h), envNorm).driveMin }))
      .sort((a, b) => a.d - b.d)[0];
    const targetNaive = (l1ByDist[0] || fallbackNearest).h;

    const naiveAssignments = victims.map((v) => {
      const drive = computeEffectiveDriveTime(haversineKm(loc, targetNaive), envNorm).driveMin;
      const waitAtArrival = targetNaive.erWaitMin;
      const totalMin = drive + waitAtArrival;
      const inc = waitsInc[v.level] ?? 3;
      // Bottleneck: every victim adds wait to the same hospital's CT/ER queue
      targetNaive.erWaitMin += inc;
      return {
        victimId: v.victimId,
        level: v.level,
        hospitalId: targetNaive.id,
        hospitalShortName: targetNaive.shortName || targetNaive.name,
        tpl: targetNaive.tpl,
        driveMin: drive,
        waitAtArrivalMin: waitAtArrival,
        stalenessPenalty: targetNaive.stalenessPenalty,
        totalMin,
        withinGoldenHour: totalMin <= ENV_CONSTANTS.GOLDEN_HOUR_MIN,
        fallbackUsed: targetNaive.ct === 0 && v.level !== 'L3',
      };
    });

    // --- 2. RIGHTTRAUMA: Deterministic Greedy Load Balancer ---
    const rtHospitals = cloneHospitals(hospitalsInput);
    const rtAssignments = victims.map((v) => {
      const triageStub = {
        level: v.level,
        requiredCaps:
          v.requiredCaps ||
          (v.level === 'L1' ? ['CT', 'NS', 'BLD', 'ICU'] : v.level === 'L2' ? ['CT', 'BLD'] : []),
      };

      const scored = rtHospitals
        .map((h) => scoreHospital(h, loc, triageStub, envNorm, nowTs))
        .sort((a, b) => {
          if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
          // Secondary fallback for L1/L2 if strict caps unavailable: prefer CT=1 over CT=0
          if (!a.eligible && !b.eligible && v.level !== 'L3') {
            if ((a.hospital.ct > 0) !== (b.hospital.ct > 0)) {
              return a.hospital.ct > 0 ? -1 : 1;
            }
          }
          return a.effectiveScore - b.effectiveScore;
        });

      const chosen = scored[0];
      const targetHosp = rtHospitals.find((h) => h.id === chosen.id);
      const waitAtArrival = targetHosp.erWaitMin;
      const totalMin = chosen.driveMin + waitAtArrival;
      const inc = waitsInc[v.level] ?? 3;
      targetHosp.erWaitMin += inc;

      return {
        victimId: v.victimId,
        level: v.level,
        hospitalId: targetHosp.id,
        hospitalShortName: targetHosp.shortName || targetHosp.name,
        tpl: targetHosp.tpl,
        driveMin: chosen.driveMin,
        waitAtArrivalMin: waitAtArrival,
        stalenessPenalty: chosen.stalenessPenalty,
        effectiveScore: chosen.effectiveScore,
        totalMin,
        withinGoldenHour: totalMin <= ENV_CONSTANTS.GOLDEN_HOUR_MIN,
        fallbackUsed: !chosen.eligible,
      };
    });

    const naive = summarize(naiveAssignments, naiveHospitals);
    const rightTrauma = summarize(rtAssignments, rtHospitals);

    return {
      victimCount: victims.length,
      counts: {
        L1: victims.filter((v) => v.level === 'L1').length,
        L2: victims.filter((v) => v.level === 'L2').length,
        L3: victims.filter((v) => v.level === 'L3').length,
      },
      env: envNorm,
      crashLoc: loc,
      naiveTarget: targetNaive.shortName || targetNaive.name,
      naive,
      rightTrauma,
      deltaGoldenHourSaved: rightTrauma.withinGoldenHour - naive.withinGoldenHour,
      deltaMaxWaitReductionMin: naive.maxCtWaitMin - rightTrauma.maxCtWaitMin,
      edgeFlags,
    };
  }

  return {
    haversineKm,
    computeFreshness,
    enrichHospital,
    computeEffectiveDriveTime,
    computeDiversionRisk,
    classifyTriage,
    scoreHospital,
    dispatch,
    buildSurgeVictims,
    allocateSurge,
  };
});
