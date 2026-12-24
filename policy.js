/* RightTrauma — Lokesh Feature #3: CoERS & Odisha Policy Packet
 * Clearly labeled "schema-ready PoC export" — never claims live government API calls.
 * Generates:
 *   1. TPL Readiness Badge (CoERS Trauma Care Preparedness Level rubric)
 *   2. PM-RAHAT Cashless Treatment Card (₹1.5 lakh / 7 days; 24h non-life / 48h life stabilization)
 *   3. Anonymous-First Rah-Veer Good Samaritan Receipt (MV Act §134A, ₹25,000 District Appraisal Committee)
 *   4. eDAR Pre-Fill JSON Export (one-click download + preview)
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaPolicy = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const POC_LABEL = 'Demo preview only — not connected to live government websites yet';

  function buildTplSummary(hospital) {
    if (!hospital) {
      return { level: 'UNKNOWN', score: 0, label: 'No facility assigned', checks: [] };
    }
    const checks = [
      { key: 'CT', label: 'CT Scan', ok: Number(hospital.ct) > 0 },
      { key: 'NS', label: 'Brain Surgeon', ok: Number(hospital.neuro) > 0 },
      { key: 'BLD', label: 'Blood Bank', ok: Number(hospital.blood) > 0 },
      { key: 'ICU', label: `ICU Beds (${hospital.icuBeds || 0})`, ok: Number(hospital.icuBeds) > 0 },
      { key: 'WAIT', label: `Wait ${hospital.erWaitMin || 0} min`, ok: Number(hospital.erWaitMin) <= 25 },
    ];
    const met = checks.filter((c) => c.ok).length;
    return {
      level: hospital.tpl || 'L3',
      score: met,
      maxScore: checks.length,
      label: `Hospital Readiness (${met} of ${checks.length} key facilities ready)`,
      freshnessTier: hospital.freshnessTier || 'UNKNOWN',
      checks,
    };
  }

  function buildPolicyPacket(dispatchResult, triageInput, diversionLog) {
    const d = dispatchResult || {};
    const h = d.primary || null;
    const refId = String(d.refId || '482').replace(/^#/, '');
    const ts = d.timestamp || new Date().toISOString();
    const loc = d.crashLoc || { lat: 20.1945, lon: 85.642, label: 'NH-16 Corridor' };
    const tInput = triageInput || {};

    const tplSummary = buildTplSummary(h);

    const pmRahatNotice = {
      eligible: true,
      schemeName: 'PM-RAHAT Cashless Road Accident Treatment Scheme',
      coverageLimit: 'Up to ₹1.5 lakh for 7 days',
      stabilizationWindow:
        d.level === 'L1'
          ? 'Up to 48 hours (life-threatening trauma)'
          : 'Up to 24 hours (non-life-threatening stabilization)',
      directive:
        'Admit and stabilize immediately without demanding advance deposit. Attach dispatch reference below.',
      refId: `#${refId}`,
      hospitalName: h ? h.name : 'Assigned Trauma Facility',
      exportLabel: POC_LABEL,
    };

    const rahVeerTicket = {
      anonymousFirst: true,
      actReference: 'Motor Vehicles Act §134A (Good Samaritan Protection)',
      rewardScheme: 'Odisha Rah-Veer Scheme — ₹25,000 reward',
      appraisalBody: 'District Appraisal Sub-Committee (Collector / SP / CDMO / RTO)',
      refId: `#${refId}`,
      gps: `${Number(loc.lat).toFixed(5)}, ${Number(loc.lon).toFixed(5)}`,
      locationLabel: loc.label || 'NH-16 Corridor',
      dropOffHospital: h ? h.shortName || h.name : 'Assigned Facility',
      timestampUtc: ts,
      withinGoldenHour: Boolean(d.withinGoldenHour),
      helperNote: 'You do NOT need to disclose your name at the ER or police desk to help this victim.',
      exportLabel: POC_LABEL,
    };

    const edarJson = {
      schemaVersion: 'edar-poc-1.0',
      exportNotice: POC_LABEL,
      caseReference: `#${refId}`,
      timestampUtc: ts,
      corridor: 'NH-16 Khordha–Bhubaneswar–Cuttack, Odisha',
      crashLocation: {
        lat: Number(loc.lat),
        lon: Number(loc.lon),
        description: loc.label || 'NH-16',
      },
      environment: d.env || { rain: false, night: false },
      crashEnergyFlag: Boolean(tInput.highEnergy),
      uncertainCallerInput: Boolean(tInput.uncertainInput),
      triageLevel: d.level || 'L2',
      modifierTags: d.modifierTags || [],
      emtClinical: {
        spineSuspected: Boolean(tInput.emt && tInput.emt.spine),
        pediatric: Boolean(tInput.emt && tInput.emt.pediatric),
        pregnant: Boolean(tInput.emt && tInput.emt.pregnant),
        unhelmeted2W: Boolean(tInput.emt && tInput.emt.unhelmeted2W),
        shockIndex: tInput.emt ? tInput.emt.shockIndex : null,
      },
      dispatch: {
        mode: d.mode || 'DIRECT',
        primaryHospitalId: h ? h.id : null,
        primaryHospitalName: h ? h.name : null,
        primaryTpl: h ? h.tpl : null,
        stopoverHospitalId: d.stopover ? d.stopover.id : null,
        estimatedTotalMin: d.totalMin || 0,
        naiveTotalMin: d.naiveTotalMin || 0,
        smsPayload: d.smsText || '',
      },
      diversionLog: Array.isArray(diversionLog) ? diversionLog.slice(0, 10) : [],
      rahVeerTicketRef: `#${refId}`,
      pmRahatCashlessFlag: true,
    };

    return {
      poCDisclaimer: POC_LABEL,
      tplSummary,
      pmRahatEligible: true,
      pmRahatNotice,
      rahVeerTicket,
      edarJson,
    };
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderPolicyModalHtml(packet) {
    const tpl = packet.tplSummary;
    const pm = packet.pmRahatNotice;
    const rv = packet.rahVeerTicket;
    const edarStr = JSON.stringify(packet.edarJson, null, 2);

    const checkPills = tpl.checks
      .map(
        (c) =>
          `<span class="cap-chip ${c.ok ? 'cap-on' : 'cap-off'}">${escapeHtml(c.label)}</span>`
      )
      .join(' ');

    return `
      <div class="policy-disclaimer">${escapeHtml(packet.poCDisclaimer)}</div>
      <div class="policy-grid">
        <div class="policy-card">
          <h3>Is This Hospital Ready? <span class="badge badge-teal">${tpl.level === 'L1' ? 'Full Trauma' : tpl.level === 'L2' ? 'District Hosp' : 'Local Clinic'}</span></h3>
          <p class="small"><strong>${escapeHtml(tpl.label)}</strong></p>
          <div style="margin-top:6px;">${checkPills}</div>
        </div>

        <div class="policy-card policy-pmrahat">
          <h3>Free Cashless Treatment (PM-RAHAT)</h3>
          <p class="big-line">${escapeHtml(pm.coverageLimit)}</p>
          <p class="small">${escapeHtml(pm.stabilizationWindow)}</p>
          <p class="small muted">${escapeHtml(pm.directive)}</p>
          <p class="mono small"><strong>Ticket:</strong> ${escapeHtml(pm.refId)} · ${escapeHtml(pm.hospitalName)}</p>
        </div>

        <div class="policy-card policy-rahveer">
          <h3>Helper Thank-You &amp; Reward (Rah-Veer) <span class="badge badge-amber">₹25,000</span></h3>
          <p class="small"><strong>No Name Needed — Safe to Help</strong> · ${escapeHtml(rv.refId)}</p>
          <p class="mono small">Place: ${escapeHtml(rv.gps)}<br/>Hospital: ${escapeHtml(rv.dropOffHospital)}<br/>Time: ${escapeHtml(rv.timestampUtc.slice(0, 19).replace('T', ' '))} UTC</p>
          <p class="small muted">Verified by the District Committee (Collector / SP / CDMO / RTO) under MV Act §134A.</p>
          <p class="small"><strong>${escapeHtml(rv.helperNote)}</strong></p>
          <div class="btn-row" style="margin-top:8px;">
            <button type="button" class="btn btn-ghost btn-sm" id="printReceiptBtn">Print Receipt</button>
          </div>
        </div>

        <div class="policy-card">
          <div class="card-head" style="margin-bottom:6px;">
            <h3 style="margin:0;">Official Accident Report File (eDAR)</h3>
            <div class="btn-row">
              <button type="button" class="btn btn-primary btn-sm" id="downloadEdarBtn">Download File</button>
              <button type="button" class="btn btn-ghost btn-sm" id="copyEdarBtn">Copy</button>
            </div>
          </div>
          <p class="small muted" style="margin:0 0 6px;">Pre-filled record so police and doctors do not have to re-type details.</p>
          <pre class="edar-pre mono">${escapeHtml(edarStr)}</pre>
        </div>
      </div>
    `;
  }

  function downloadEdarJson(packet) {
    if (typeof document === 'undefined') return;
    const blob = new Blob([JSON.stringify(packet.edarJson, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const cleanRef = String(packet.edarJson.caseReference || 'case').replace(/[^a-zA-Z0-9_-]/g, '');
    a.download = `righttrauma-edar-${cleanRef}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    POC_LABEL,
    buildTplSummary,
    buildPolicyPacket,
    renderPolicyModalHtml,
    downloadEdarJson,
  };
});
