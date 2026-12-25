/* RightTrauma — Lokesh Feature #9: Reproducible Seed URLs, Benchmark CI Table & Failure Curve SVG */
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaBenchmarks = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function parseSeedParams(searchStr) {
    const params = new URLSearchParams(searchStr || (typeof window !== 'undefined' ? window.location.search : ''));
    const out = {};
    if (params.has('seed')) out.seed = params.get('seed');
    if (params.has('rain')) out.rain = params.get('rain') === '1' || params.get('rain') === 'true';
    if (params.has('night')) out.night = params.get('night') === '1' || params.get('night') === 'true';
    if (params.has('stale')) {
      const s = Number(params.get('stale'));
      if (Number.isFinite(s) && s >= 0 && s <= 1) out.staleRate = s;
    }
    if (params.has('lang')) {
      const l = params.get('lang');
      if (l === 'or' || l === 'en') out.lang = l;
    }
    if (params.has('dz')) out.deadZone = params.get('dz') === '1' || params.get('dz') === 'true';
    if (params.has('tab')) out.tab = params.get('tab');
    if (params.has('scenario')) out.scenario = params.get('scenario');
    return out;
  }

  function buildReplayUrl(opts) {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'http://127.0.0.1:8080/';
    const p = new URLSearchParams();
    p.set('seed', String(opts.seed || '20261226'));
    p.set('rain', opts.rain ? '1' : '0');
    p.set('night', opts.night ? '1' : '0');
    p.set('stale', String(opts.staleRate ?? 0.25));
    p.set('lang', opts.lang === 'or' ? 'or' : 'en');
    if (opts.deadZone) p.set('dz', '1');
    if (opts.scenario) p.set('scenario', opts.scenario);
    if (opts.tab) p.set('tab', opts.tab);
    return `${base}?${p.toString()}`;
  }

  function renderFailureCurveSvg(data) {
    if (!data || !Array.isArray(data.staleSweep) || !Array.isArray(data.deadZoneSweep)) return '';
    const W = 680;
    const H = 220;
    const padL = 52;
    const padR = 26;
    const padT = 36;
    const padB = 42;
    const halfW = (W - padL - padR - 46) / 2;

    function panel(title, pts, xKey, xUnit, xOffset, color, metricKey, yMin, yMax, yLabel) {
      const plotW = halfW;
      const plotH = H - padT - padB;
      const xVals = pts.map((p) => Number(p[xKey]));
      const maxX = Math.max(...xVals, 1);
      const scaleX = (v) => xOffset + (v / maxX) * plotW;
      const scaleY = (v) => padT + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

      const poly = pts.map((p) => `${scaleX(p[xKey]).toFixed(1)},${scaleY(p[metricKey]).toFixed(1)}`).join(' ');
      const grid = [yMin, (yMin + yMax) / 2, yMax]
        .map((gv) => {
          const gy = scaleY(gv);
          return `<line x1="${xOffset}" y1="${gy}" x2="${xOffset + plotW}" y2="${gy}" stroke="rgba(31,27,22,0.08)" stroke-width="1"/>
            <text x="${xOffset - 8}" y="${gy + 4}" text-anchor="end" fill="#7b7266" font-size="10" font-family="IBM Plex Mono,monospace">${Math.round(gv)}${yLabel}</text>`;
        })
        .join('');
      const dots = pts
        .map((p) => {
          const cx = scaleX(p[xKey]);
          const cy = scaleY(p[metricKey]);
          return `<circle cx="${cx}" cy="${cy}" r="4" fill="${color}" stroke="#fdfbf7" stroke-width="1.5"/>
            <text x="${cx}" y="${cy - 9}" text-anchor="middle" fill="#1f1b16" font-size="10" font-weight="500" font-family="IBM Plex Mono,monospace">${p[metricKey]}${yLabel}</text>
            <text x="${cx}" y="${H - 16}" text-anchor="middle" fill="#5e554a" font-size="10" font-family="IBM Plex Mono,monospace">${p[xKey]}${xUnit}</text>`;
        })
        .join('');
      return `
        <text x="${xOffset}" y="22" fill="#1f1b16" font-size="12" font-weight="500" font-family="Instrument Sans,system-ui,sans-serif">${title}</text>
        ${grid}
        <line x1="${xOffset}" y1="${padT}" x2="${xOffset}" y2="${padT + plotH}" stroke="rgba(31,27,22,0.22)" stroke-width="1"/>
        <line x1="${xOffset}" y1="${padT + plotH}" x2="${xOffset + plotW}" y2="${padT + plotH}" stroke="rgba(31,27,22,0.22)" stroke-width="1"/>
        <polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2"/>
        ${dots}
      `;
    }

    const p1 = panel(
      'Old Hospital Info vs wrong-door referrals',
      data.staleSweep,
      'staleRatePct',
      '%',
      padL,
      '#c42b2b',
      'rightTraumaReferralPct',
      0,
      6,
      '%'
    );
    const p2 = panel(
      'Dead-zone SMS delay vs median arrival',
      data.deadZoneSweep,
      'deadZoneDelayMin',
      'm',
      padL + halfW + 46,
      '#0f6e66',
      'rightTraumaMedianMin',
      15,
      30,
      'm'
    );

    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="When RightTrauma slows down charts" style="width:100%;height:auto;display:block;background:#fdfbf7;border:1px solid rgba(31,27,22,0.09);border-radius:10px;">
      ${p1}
      ${p2}
    </svg>`;
  }

  return {
    parseSeedParams,
    buildReplayUrl,
    renderFailureCurveSvg,
  };
});
