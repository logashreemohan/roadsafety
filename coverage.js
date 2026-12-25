/* RightTrauma — Lokesh Feature #8: Monsoon-Night NH-16 Coverage Gap Map (CMO Policy Mode)
 * Repurposes Loga's engine.js routing function (zero new backend).
 * Samples 35 GPS points along NH-16 Khordha–Bhubaneswar–Cuttack corridor and classifies:
 *   Green : L1 definitive care <= 40m
 *   Amber : Stabilize-First CHC <= 40m AND total L1 <= 60m
 *   Red   : Golden-Hour coverage gap (> 60m)
 */
(function (root, factory) {
  const contract =
    typeof module === 'object' && module.exports
      ? require('./contract.js')
      : root.RightTraumaContract;
  const engine =
    typeof module === 'object' && module.exports
      ? require('./engine.js')
      : root.RightTraumaEngine;
  const exported = factory(contract, engine);
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaCoverage = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, E) {
  'use strict';

  // NH-16 extended corridor waypoints (Balugaon/West Khordha -> Tangi/North Cuttack, ~80 km)
  const WAYPOINTS = [
    { lat: 20.085, lon: 85.420, label: 'West Khordha (NH-16 km 348)' },
    { lat: 20.145, lon: 85.552, label: 'Khordha Bypass West' },
    { lat: 20.182, lon: 85.616, label: 'DHH Khordha' },
    { lat: 20.214, lon: 85.695, label: 'Jatni Junction' },
    { lat: 20.231, lon: 85.775, label: 'AIIMS BBSR' },
    { lat: 20.259, lon: 85.826, label: 'Capital BBSR' },
    { lat: 20.319, lon: 85.825, label: 'BBSR North L2' },
    { lat: 20.472, lon: 85.888, label: 'SCB Cuttack' },
    { lat: 20.576, lon: 85.947, label: 'CHC Tangi' },
    { lat: 20.665, lon: 86.020, label: 'Chhatia / North NH-16' },
  ];

  function sampleCorridorPoints(count) {
    const n = Math.max(10, Math.min(60, Number(count) || 35));
    const segLens = [];
    let totalKm = 0;
    for (let i = 0; i < WAYPOINTS.length - 1; i++) {
      const len = E.haversineKm(WAYPOINTS[i], WAYPOINTS[i + 1]) * C.ENV_CONSTANTS.ROAD_WINDING_FACTOR;
      segLens.push(len);
      totalKm += len;
    }

    const pts = [];
    for (let i = 0; i < n; i++) {
      const targetKm = (i / (n - 1)) * totalKm;
      let acc = 0;
      let segIdx = 0;
      while (segIdx < segLens.length - 1 && acc + segLens[segIdx] < targetKm) {
        acc += segLens[segIdx];
        segIdx++;
      }
      const frac = segLens[segIdx] > 0 ? (targetKm - acc) / segLens[segIdx] : 0;
      const a = WAYPOINTS[segIdx];
      const b = WAYPOINTS[segIdx + 1];
      pts.push({
        idx: i,
        km: Math.round(targetKm * 10) / 10,
        lat: a.lat + (b.lat - a.lat) * frac,
        lon: a.lon + (b.lon - a.lon) * frac,
      });
    }
    return { totalKm: Math.round(totalKm * 10) / 10, points: pts };
  }

  function analyzeCorridor(hospitals, env, opts) {
    const options = opts || {};
    const sampleCount = options.sampleCount || 35;
    const addAlsMid = Boolean(options.repositionAls);
    const upgradeChcBlood = Boolean(options.addChcBlood);

    // Optional simulated CMO interventions
    const simHospitals = (hospitals || []).map((h) => Object.assign({}, h));
    if (upgradeChcBlood) {
      simHospitals.forEach((h) => {
        if (h.id === 'TANGI_CHC' || h.id === 'JATNI_CHC') {
          h.blood = Math.max(h.blood || 0, 2);
          h.ct = h.id === 'TANGI_CHC' ? 1 : h.ct;
          h.icuBeds = Math.max(h.icuBeds || 0, 2);
        }
      });
    }
    if (addAlsMid) {
      // Simulate staging 1 ALS mobile stabilization unit on the West Khordha stretch
      simHospitals.push({
        id: 'ALS_UNIT_1',
        name: 'Mobile ALS Unit #1 (West Khordha)',
        shortName: 'ALS West',
        tpl: 'L2',
        lat: 20.12,
        lon: 85.49,
        ct: 1,
        neuro: 0,
        blood: 2,
        icuBeds: 2,
        erWaitMin: 5,
        lastHeartbeatTs: new Date().toISOString(),
      });
    }

    const { totalKm, points } = sampleCorridorPoints(sampleCount);
    const kmPerStep = totalKm / Math.max(1, points.length - 1);
    const severeTriage = { conscious: false, breathing: true, bleeding: true, highEnergy: true };

    const segments = points.map((pt) => {
      const res = E.dispatch(severeTriage, pt, simHospitals, env, { refId: `GAP${pt.idx}` });
      const l1Drive = res.breakdown.drive || 0;
      const total = res.totalMin || 0;
      let status = 'RED';
      if (l1Drive <= 40 && res.mode === 'DIRECT') {
        status = 'GREEN';
      } else if (total <= 60) {
        status = 'AMBER';
      }
      return {
        idx: pt.idx,
        km: pt.km,
        lat: pt.lat,
        lon: pt.lon,
        status,
        mode: res.mode,
        primaryName: res.primary ? res.primary.shortName : 'None',
        totalMin: total,
        l1DriveMin: l1Drive,
      };
    });

    const greenCount = segments.filter((s) => s.status === 'GREEN').length;
    const amberCount = segments.filter((s) => s.status === 'AMBER').length;
    const redCount = segments.filter((s) => s.status === 'RED').length;
    const redKm = Math.round(redCount * kmPerStep * 10) / 10;
    const amberKm = Math.round(amberCount * kmPerStep * 10) / 10;
    const greenKm = Math.round(greenCount * kmPerStep * 10) / 10;

    return {
      totalKm,
      sampleCount: segments.length,
      env: { rain: Boolean(env && env.rain), night: Boolean(env && env.night) },
      counts: { green: greenCount, amber: amberCount, red: redCount },
      km: { green: greenKm, amber: amberKm, red: redKm },
      segments,
    };
  }

  function buildCmoRecommendation(baseline, current, options) {
    const cond =
      current.env.rain && current.env.night
        ? 'monsoon nights'
        : current.env.rain
        ? 'monsoon conditions'
        : current.env.night
        ? 'night hours'
        : 'clear daylight';

    if (options && (options.repositionAls || options.addChcBlood) && baseline.km.red > 0) {
      const closedKm = Math.max(0, Math.round((baseline.km.red - current.km.red) * 10) / 10);
      const pctClosed = Math.round((closedKm / Math.max(0.1, baseline.km.red)) * 100);
      const actions = [];
      if (options.repositionAls) actions.push('placing 1 extra ambulance west of Khordha');
      if (options.addChcBlood) actions.push('adding blood and a CT scanner at CHC Tangi');
      return `Result: ${actions.join(' and ')} fixes ${closedKm} km (about ${pctClosed}%) of the slow red zone during ${cond}.`;
    }

    if (current.km.red > 0) {
      return `During ${cond}, ${current.km.red} km of NH-16 takes longer than 60 minutes — try the two checkboxes above to see how to fix it.`;
    }
    if (current.km.amber > 0) {
      return `During ${cond}, zero red zones remain (>60 min). Only ${current.km.amber} km needs a quick first-aid stop before the main hospital.`;
    }
    return `During ${cond}, the entire ${current.totalKm} km stretch reaches a full trauma hospital within 40 minutes.`;
  }

  function renderGapSvg(analysis) {
    const W = 720;
    const H = 188;
    const padX = 32;
    const barY = 72;
    const barH = 36;
    const segW = (W - padX * 2) / analysis.segments.length;
    const colorMap = { GREEN: '#16803d', AMBER: '#d97706', RED: '#c42b2b' };

    const rects = analysis.segments
      .map((s, i) => {
        const x = padX + i * segW;
        return `<rect x="${x.toFixed(1)}" y="${barY}" width="${(segW + 0.6).toFixed(1)}" height="${barH}" fill="${colorMap[s.status]}">
          <title>km ${s.km}: ${s.status} (${s.totalMin}m total to ${s.primaryName}, ${s.mode})</title>
        </rect>`;
      })
      .join('');

    const milestones = [
      { label: 'W. Khordha', idx: 0 },
      { label: 'DHH Khordha', idx: 9 },
      { label: 'AIIMS BBSR', idx: 16 },
      { label: 'SCB Cuttack', idx: 26 },
      { label: 'N. Tangi', idx: 34 },
    ]
      .map((m) => {
        const x = padX + (m.idx / Math.max(1, analysis.segments.length - 1)) * (W - padX * 2);
        const anchor = m.idx === 0 ? 'start' : m.idx === 34 ? 'end' : 'middle';
        return `<line x1="${x}" y1="${barY - 6}" x2="${x}" y2="${barY + barH + 8}" stroke="rgba(31,27,22,0.28)" stroke-width="1"/>
          <text x="${x}" y="${barY + barH + 24}" text-anchor="${anchor}" fill="#5e554a" font-size="11" font-family="Instrument Sans,system-ui,sans-serif">${m.label}</text>`;
      })
      .join('');

    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="NH-16 Highway Safety Map" style="width:100%;height:auto;display:block;border-radius:10px;background:#f2ede3;border:1px solid rgba(31,27,22,0.09);">
      <text x="${padX}" y="30" fill="#1f1b16" font-size="13" font-weight="500" font-family="Instrument Sans,system-ui,sans-serif">NH-16 corridor reach (${analysis.totalKm} km across ${analysis.sampleCount} sampled points)</text>
      <text x="${padX}" y="48" fill="#7b7266" font-size="11" font-family="Instrument Sans,system-ui,sans-serif">Green: direct within 40m · Amber: stabilize first within 60m · Red: over 60m</text>
      ${rects}
      <rect x="${padX}" y="${barY}" width="${W - padX * 2}" height="${barH}" fill="none" stroke="rgba(31,27,22,0.18)" stroke-width="1" rx="4"/>
      ${milestones}
    </svg>`;
  }

  return {
    WAYPOINTS,
    sampleCorridorPoints,
    analyzeCorridor,
    buildCmoRecommendation,
    renderGapSvg,
  };
});
