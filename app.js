/* RightTrauma — Unified Controller (Loga #1,#2,#4 + Naresh #5,#6,#7 + Lokesh #3,#8,#9)
 * Clean, easy, plain-language UX · Works online with server.py OR offline via localStorage.
 */
(function () {
  'use strict';

  const C = window.RightTraumaContract;
  const E = window.RightTraumaEngine;
  const S = window.RightTraumaSMS;
  const T = window.RightTraumaTriage;
  const P = window.RightTraumaPolicy;
  const G = window.RightTraumaCoverage;
  const B = window.RightTraumaBenchmarks;

  const EMBEDDED_SEED = [
    { id: 'AIIMS', name: 'AIIMS Bhubaneswar', shortName: 'AIIMS BBSR', tpl: 'L1', lat: 20.2312, lon: 85.7751, corridorKm: 18.0, ct: 1, neuro: 1, blood: 2, icuBeds: 4, picu: 1, obReady: 1, erWaitMin: 14, heartbeatOffsetHours: 0.4, backupPhone: '+91-674-2476001' },
    { id: 'SCB', name: 'SCB Medical College & Hospital, Cuttack', shortName: 'SCB Cuttack', tpl: 'L1', lat: 20.4716, lon: 85.8878, corridorKm: 47.0, ct: 1, neuro: 1, blood: 2, icuBeds: 6, picu: 1, obReady: 1, erWaitMin: 18, heartbeatOffsetHours: 1.1, backupPhone: '+91-671-2414080' },
    { id: 'CAPITAL', name: 'Capital Hospital, Bhubaneswar', shortName: 'Capital BBSR', tpl: 'L2', lat: 20.2588, lon: 85.8261, corridorKm: 24.5, ct: 1, neuro: 0, blood: 2, icuBeds: 3, picu: 1, obReady: 1, erWaitMin: 16, heartbeatOffsetHours: 3.4, backupPhone: '+91-674-2391983' },
    { id: 'KHORDHA', name: 'District HQ Hospital, Khordha', shortName: 'DHH Khordha', tpl: 'L2', lat: 20.1815, lon: 85.6164, corridorKm: 4.0, ct: 1, neuro: 0, blood: 1, icuBeds: 2, picu: 0, obReady: 1, erWaitMin: 12, heartbeatOffsetHours: 7.5, backupPhone: '+91-6755-220108' },
    { id: 'JATNI_CHC', name: 'CHC Jatni (Stabilization Unit)', shortName: 'CHC Jatni', tpl: 'L3', lat: 20.1656, lon: 85.7069, corridorKm: 9.5, ct: 0, neuro: 0, blood: 1, icuBeds: 1, picu: 0, obReady: 1, erWaitMin: 8, heartbeatOffsetHours: 0.9, backupPhone: '+91-674-2490108' },
    { id: 'TANGI_CHC', name: 'CHC Tangi (NH-16 Corridor)', shortName: 'CHC Tangi', tpl: 'L3', lat: 20.5762, lon: 85.9465, corridorKm: 59.0, ct: 0, neuro: 0, blood: 0, icuBeds: 0, picu: 0, obReady: 0, erWaitMin: 6, heartbeatOffsetHours: 4.2, backupPhone: '+91-671-2590108' },
    { id: 'SUM_L2', name: 'Kalinga / Bhubaneswar Trauma L2 (PoC Node)', shortName: 'BBSR Trauma L2', tpl: 'L2', lat: 20.3185, lon: 85.8245, corridorKm: 31.0, ct: 1, neuro: 0, blood: 2, icuBeds: 3, picu: 1, obReady: 1, erWaitMin: 15, heartbeatOffsetHours: 1.6, backupPhone: '+91-674-2740108' },
  ];

  // Fallback benchmark payload matching python benchmark.py --runs 1000 --seed 20261226
  const EMBEDDED_BENCHMARK = {
    seed: 20261226,
    runs: 1000,
    policies: {
      naive_nearest: { medianMin: 23.9, p95Min: 87.9, goldenHourPct: 69.5, goldenHourCi95: [66.6, 72.4], referralLoopPct: 35.6, referralReductionPct: 0.0, overTriagePct: 0.0 },
      always_l1: { medianMin: 33.5, p95Min: 78.5, goldenHourPct: 85.3, goldenHourCi95: [83.1, 87.5], referralLoopPct: 9.7, referralReductionPct: 72.8, overTriagePct: 22.8 },
      right_trauma: { medianMin: 19.6, p95Min: 62.5, goldenHourPct: 94.3, goldenHourCi95: [92.9, 95.7], referralLoopPct: 2.1, referralReductionPct: 94.1, overTriagePct: 5.4 },
    },
    staleSweep: [
      { staleRatePct: 0, rightTraumaReferralPct: 0.7, rightTraumaGoldenHourPct: 91.7, rightTraumaMedianMin: 18.9 },
      { staleRatePct: 10, rightTraumaReferralPct: 1.3, rightTraumaGoldenHourPct: 93.9, rightTraumaMedianMin: 18.9 },
      { staleRatePct: 25, rightTraumaReferralPct: 2.7, rightTraumaGoldenHourPct: 93.1, rightTraumaMedianMin: 19.1 },
      { staleRatePct: 40, rightTraumaReferralPct: 4.2, rightTraumaGoldenHourPct: 93.3, rightTraumaMedianMin: 18.3 },
    ],
    deadZoneSweep: [
      { deadZoneDelayMin: 0, rightTraumaMedianMin: 19.6, rightTraumaGoldenHourPct: 94.3 },
      { deadZoneDelayMin: 2, rightTraumaMedianMin: 20.6, rightTraumaGoldenHourPct: 93.8 },
      { deadZoneDelayMin: 5, rightTraumaMedianMin: 22.1, rightTraumaGoldenHourPct: 93.4 },
      { deadZoneDelayMin: 10, rightTraumaMedianMin: 24.6, rightTraumaGoldenHourPct: 92.9 },
    ],
    assumptions: C.POC_ASSUMPTIONS,
  };

  const outbox = new S.OutboxQueue();
  const state = {
    lang: 'en',
    tab: 'triage',
    seed: '20261226',
    staleRate: 0.15,
    serverOnline: false,
    signal: '4G',
    env: { rain: true, night: true },
    scenarioId: 'ramesh_direct',
    ackMode: 'demo',
    crashLoc: Object.assign({}, C.SCENARIO_PRESETS[0].crashLoc),
    triageAnswers: {
      conscious: 'no',
      breathing: 'yes',
      bleeding: 'yes',
      highEnergy: 'yes',
    },
    panicRemaining: 10,
    panicTimer: null,
    panicTriggered: false,
    userTouchedTriage: false,
    hospitals: [],
    smsLog: [],
    diversionEvents: [],
    lastDispatch: null,
    lastPolicyPacket: null,
    activePrimaryId: null,
    ackTracker: null,
    countdownHandle: null,
    refCounter: 482,
    benchData: EMBEDDED_BENCHMARK,
  };

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (s) =>
    String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function loadLocalJson(key, fb) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fb; } catch (_) { return fb; }
  }
  function saveLocalJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) { /* ignore */ }
  }

  function setServerBadge(online) {
    state.serverOnline = online;
    const pill = $('serverStatusPill');
    pill.textContent = online ? 'Ready' : 'Offline Ready';
    pill.className = `pill ${online ? 'pill-online' : 'pill-offline'}`;
  }

  function showBanner(msg, kind) {
    const el = $('alertBanner');
    if (!msg) { el.classList.add('hidden'); return; }
    el.textContent = msg;
    el.className = `banner ${kind === 'divert' ? 'banner-divert' : kind === 'ok' ? 'banner-ok' : 'banner-warn'}`;
  }

  function appendLog(entry) {
    const item = Object.assign({ timestamp: new Date().toISOString() }, entry);
    state.smsLog.unshift(item);
    state.smsLog = state.smsLog.slice(0, 60);
    saveLocalJson(C.SMS_CONSTANTS.SMS_LOG_STORAGE_KEY, state.smsLog);
    renderSmsLog();
  }

  async function apiPost(url, payload) {
    if (!state.serverOnline) return null;
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
      return { ok: res.ok, data: await res.json() };
    } catch (_) {
      setServerBadge(false);
      return null;
    }
  }

  // Convert visual triage card answers + EMT drawer into locked triageInput contract
  function getCurrentTriageInput() {
    const a = state.triageAnswers;
    const anyUnsure = Object.values(a).includes('unsure') || state.panicTriggered;
    const hrVal = $('emtHr') ? $('emtHr').value : '';
    const sbpVal = $('emtSbp') ? $('emtSbp').value : '';
    return C.createDefaultTriageInput({
      conscious: a.conscious !== 'no',
      breathing: a.breathing !== 'no',
      bleeding: a.bleeding === 'yes',
      highEnergy: a.highEnergy === 'yes',
      uncertainInput: anyUnsure,
      emt: {
        unhelmeted2W: $('emtUnhelmeted') ? $('emtUnhelmeted').checked : false,
        pediatric: $('emtPediatric') ? $('emtPediatric').checked : false,
        pregnant: $('emtPregnant') ? $('emtPregnant').checked : false,
        spine: $('emtSpine') ? $('emtSpine').checked : false,
        hr: hrVal ? Number(hrVal) : null,
        sbp: sbpVal ? Number(sbpVal) : null,
      },
    });
  }

  function applyScenario(scenarioId, resetAnswers) {
    const sc = C.SCENARIO_PRESETS.find((s) => s.id === scenarioId) || C.SCENARIO_PRESETS[0];
    state.scenarioId = sc.id;
    state.crashLoc = Object.assign({}, sc.crashLoc);
    if (sc.id === 'monsoon_stabilize') {
      // Push crash slightly west so L1 ETA cleanly crosses 40m in Monsoon+Night and flips to Stabilize-First!
      state.crashLoc = { lat: 20.125, lon: 85.485, label: 'NH-16 West of Khordha (Remote km 352)' };
      state.env = { rain: true, night: true };
      $('toggleRain').checked = true;
      $('toggleNight').checked = true;
    }
    if (resetAnswers) {
      const ti = sc.triage;
      state.triageAnswers = {
        conscious: ti.uncertainInput ? 'unsure' : ti.conscious ? 'yes' : 'no',
        breathing: ti.breathing ? 'yes' : 'no',
        bleeding: ti.bleeding ? 'yes' : 'no',
        highEnergy: ti.highEnergy ? 'yes' : 'no',
      };
      state.panicTriggered = false;
      $('emtUnhelmeted').checked = Boolean(ti.emt && ti.emt.unhelmeted2W);
      $('emtPediatric').checked = Boolean(ti.emt && ti.emt.pediatric);
      $('emtPregnant').checked = Boolean(ti.emt && ti.emt.pregnant);
      $('emtSpine').checked = Boolean(ti.emt && ti.emt.spine);
      $('emtHr').value = ti.emt && ti.emt.hr ? ti.emt.hr : '';
      $('emtSbp').value = ti.emt && ti.emt.sbp ? ti.emt.sbp : '';
    }
    $('scenarioSelect').value = state.scenarioId;
  }

  // Apply URL Seed Params on startup (#9)
  function applyUrlParams() {
    const qp = B.parseSeedParams();
    if (qp.seed) state.seed = qp.seed;
    if (qp.rain !== undefined) { state.env.rain = qp.rain; $('toggleRain').checked = qp.rain; }
    if (qp.night !== undefined) { state.env.night = qp.night; $('toggleNight').checked = qp.night; }
    if (qp.staleRate !== undefined) state.staleRate = qp.staleRate;
    if (qp.lang) state.lang = qp.lang;
    if (qp.deadZone) handleSignalChange('DEAD_ZONE', true);
    if (qp.scenario) applyScenario(qp.scenario, true);
    if (qp.tab && ['triage', 'dispatch', 'surge', 'coverage', 'benchmarks'].includes(qp.tab)) {
      state.tab = qp.tab;
    }
    $('seedInput').value = state.seed;
  }

  // 10-Second Panic Safety Timer (#6)
  function startPanicTimer() {
    stopPanicTimer();
    state.panicRemaining = 10;
    state.panicTriggered = false;
    state.userTouchedTriage = false;
    renderPanicBar();
    state.panicTimer = setInterval(() => {
      if (state.userTouchedTriage) {
        stopPanicTimer();
        renderPanicBar();
        return;
      }
      state.panicRemaining -= 1;
      if (state.panicRemaining <= 0) {
        stopPanicTimer();
        state.panicTriggered = true;
        state.triageAnswers = { conscious: 'unsure', breathing: 'unsure', bleeding: 'unsure', highEnergy: 'unsure' };
        renderTriageCards();
        renderPanicBar();
        recomputeAndRender(false);
      } else {
        renderPanicBar();
      }
    }, 1000);
  }

  function stopPanicTimer() {
    if (state.panicTimer) {
      clearInterval(state.panicTimer);
      state.panicTimer = null;
    }
  }

  function renderPanicBar() {
    const t = T.getText(state.lang);
    const bar = $('panicBar');
    const txt = $('panicText');
    if (state.panicTriggered) {
      bar.className = 'panic-bar triggered';
      txt.textContent = t.panicTriggered;
    } else if (Object.values(state.triageAnswers).includes('unsure')) {
      bar.className = 'panic-bar triggered';
      txt.textContent = t.uncertainNote;
    } else if (state.panicTimer && !state.userTouchedTriage) {
      bar.className = 'panic-bar';
      txt.textContent = t.panicCounting(state.panicRemaining);
    } else {
      bar.className = 'panic-bar';
      txt.textContent = t.panicIdle;
    }
  }

  function applyLanguage() {
    const t = T.getText(state.lang);
    document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === state.lang));
    $('tabLabelTriage').textContent = t.tabTriage;
    $('tabLabelMap').textContent = t.tabMap;
    $('tabLabelSurge').textContent = t.tabSurge;
    $('tabLabelGap').textContent = t.tabGap;
    $('tabLabelBench').textContent = t.tabBench;
    $('heroStepTitle').textContent = t.heroStepTitle;
    $('heroStepSub').textContent = t.heroStepSub;
    $('speakBtn').textContent = t.speakBtn;
    $('stopSpeakBtn').textContent = t.stopSpeak;
    $('emtToggleLabel').textContent = t.emtToggle;
    $('emtHintText').textContent = t.emtHint;
    $('lblEmtUnhelmeted').textContent = t.emtUnhelmeted;
    $('lblEmtPediatric').textContent = t.emtPediatric;
    $('lblEmtPregnant').textContent = t.emtPregnant;
    $('lblEmtSpine').textContent = t.emtSpine;
    $('lblEmtVitals').textContent = t.emtVitals;
    $('heroDispatchBtn').textContent = t.dispatchCta;
    $('heroPolicyBtn').textContent = t.policyCta;
    $('wfTitle').textContent = t.waterfallTitle;
    $('wfSub').textContent = t.waterfallSub;
    renderTriageCards();
    renderPanicBar();
    if (state.lastDispatch) renderWaterfall(state.lastDispatch);
    updateReplayPreview();
  }

  function renderTriageCards() {
    const t = T.getText(state.lang);
    const items = [
      { key: 'conscious', label: t.qConscious, icon: T.PICTOGRAMS.conscious, goodIsYes: true },
      { key: 'breathing', label: t.qBreathing, icon: T.PICTOGRAMS.breathing, goodIsYes: true },
      { key: 'bleeding', label: t.qBleeding, icon: T.PICTOGRAMS.bleeding, goodIsYes: false },
      { key: 'highEnergy', label: t.qHighEnergy, icon: T.PICTOGRAMS.highEnergy, goodIsYes: false },
    ];
    $('triageCards').innerHTML = items
      .map((it) => {
        const val = state.triageAnswers[it.key];
        const cls = (opt) => {
          if (val !== opt) return 't-opt';
          if (opt === 'unsure') return 't-opt sel-amber';
          const isGood = it.goodIsYes ? opt === 'yes' : opt === 'no';
          return `t-opt ${isGood ? 'sel-green' : 'sel-red'}`;
        };
        return `
          <div class="t-card">
            <div class="t-card-top">
              ${it.icon}
              <div class="t-card-q">${escapeHtml(it.label)}</div>
            </div>
            <div class="t-opts">
              <button type="button" class="${cls('yes')}" data-q="${it.key}" data-v="yes">${escapeHtml(t.yes)}</button>
              <button type="button" class="${cls('no')}" data-q="${it.key}" data-v="no">${escapeHtml(t.no)}</button>
              <button type="button" class="${cls('unsure')}" data-q="${it.key}" data-v="unsure">${escapeHtml(t.notSure)}</button>
            </div>
          </div>`;
      })
      .join('');

    $('triageCards').querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.userTouchedTriage = true;
        state.panicTriggered = false;
        stopPanicTimer();
        state.triageAnswers[btn.dataset.q] = btn.dataset.v;
        renderTriageCards();
        renderPanicBar();
        recomputeAndRender(false);
      });
    });
  }

  function renderShockIndexBadge() {
    const t = T.getText(state.lang);
    const si = T.computeShockIndex($('emtHr').value, $('emtSbp').value);
    const badge = $('shockIndexBadge');
    const note = $('shockIndexNote');
    if (si.value === null) {
      badge.textContent = 'Check: —';
      badge.className = 'badge badge-muted';
      note.textContent = 'Type both numbers. If Heart Rate is near or higher than Blood Pressure, we upgrade the hospital for safety.';
    } else if (si.alert) {
      badge.textContent = `Warning (${si.value.toFixed(2)})`;
      badge.className = 'badge badge-red';
      note.textContent = t.siWarn;
      note.style.color = 'var(--red)';
      note.style.fontWeight = '700';
      return;
    } else {
      badge.textContent = `Steady (${si.value.toFixed(2)})`;
      badge.className = 'badge badge-green';
      note.textContent = t.siNormal;
    }
    note.style.color = '';
    note.style.fontWeight = '';
  }

  function recomputeAndRender(detectDiversion) {
    renderShockIndexBadge();
    const triageInput = getCurrentTriageInput();
    const prevPrimaryId = state.activePrimaryId;
    const res = E.dispatch(triageInput, state.crashLoc, state.hospitals, state.env, {
      refId: String(state.refCounter),
    });
    res.smsText = S.encodeOutboundSMS(res);
    state.lastDispatch = res;
    state.lastPolicyPacket = P.buildPolicyPacket(res, triageInput, state.diversionEvents);
    const newPrimaryId = res.primary ? res.primary.id : null;
    state.activePrimaryId = newPrimaryId;

    if (detectDiversion && prevPrimaryId && newPrimaryId && prevPrimaryId !== newPrimaryId) {
      const msg = `Route changed! Switching from ${prevPrimaryId} to ${res.primary.shortName || newPrimaryId} (${res.totalMin} min).`;
      state.diversionEvents.unshift({ timestamp: new Date().toISOString(), from: prevPrimaryId, to: newPrimaryId, reason: 'Hospital sent status update' });
      showBanner(msg, 'divert');
    }

    renderHeroResult(res);
    renderWaterfall(res);
    renderSpeedSummary();
    renderDispatchSummary(res);
    renderOutboundPreview(res);
    renderCorridorSvg(res);
    renderHospitalTable(res);
    renderSurge();
    renderCoverageGap();
    updateReplayPreview();
  }

  function renderHeroResult(res) {
    const levelLabel = res.level === 'L1' ? 'Very Urgent' : res.level === 'L2' ? 'Urgent' : 'Minor';
    const lvlBadge = $('heroLevelBadge');
    lvlBadge.textContent = levelLabel;
    lvlBadge.className = `badge ${res.level === 'L1' ? 'badge-red' : res.level === 'L2' ? 'badge-amber' : 'badge-teal'}`;

    const p = res.primary;
    const saved = res.minutesSavedVsNaive;
    const margin = res.goldenHourMarginMin;
    const hospKind = p ? (p.tpl === 'L1' ? 'full trauma hospital' : p.tpl === 'L2' ? 'district hospital' : 'local clinic') : 'hospital';
    const modeText =
      res.mode === 'STABILIZE_FIRST'
        ? `Quick first-aid stop at ${escapeHtml(res.stopover ? res.stopover.shortName : 'local clinic')} (${res.stopover ? res.stopover.driveMin : 0} min) → then ${escapeHtml(p ? p.shortName : 'big hospital')}`
        : `Go straight to this ready ${hospKind}`;

    $('heroResultBody').innerHTML = `
      <div class="hero-dest">
        <div>
          <div class="hero-dest-name">${escapeHtml(p ? p.shortName || p.name : 'No hospital found')}</div>
          <div class="small muted">${modeText}</div>
        </div>
        <div class="hero-dest-eta">${res.totalMin} min</div>
      </div>
      <div class="btn-row">
        <span class="badge ${res.withinGoldenHour ? 'badge-green' : 'badge-red'}">${res.withinGoldenHour ? `✓ ${margin} min to spare` : `✕ ${Math.abs(margin)} min late`}</span>
        <span class="badge badge-teal">Saves ${Math.max(0, saved)} min vs nearest clinic (${res.naiveTotalMin} min)</span>
        <span class="badge badge-navy">${res.mode === 'STABILIZE_FIRST' ? 'Quick Stop First' : 'Direct Trip'}</span>
      </div>
      ${res.warnings.length ? `<div class="warn-item">${escapeHtml(res.warnings[0])}</div>` : ''}
    `;
    $('heroSmsPreview').textContent = res.smsText;
    $('heroSmsLen').textContent = `${res.smsText.length}/${C.SMS_CONSTANTS.MAX_CHARS}`;
  }

  function renderWaterfall(res) {
    const tags = [];
    tags.push(state.env.rain ? 'Rainy' : 'Clear');
    tags.push(state.env.night ? 'Night' : 'Day');
    $('wfEnvBadge').textContent = tags.join(' · ');
    $('waterfallContainer').innerHTML = T.renderWaterfallHtml(res, state.lang);
  }

  function renderSpeedSummary() {
    const slow = state.env.rain && state.env.night ? 'Rain & night (much slower)' : state.env.rain ? 'Rainy roads (slower)' : state.env.night ? 'Night driving (slower)' : 'Clear day (normal speed)';
    $('speedSummary').textContent = `Road speed: ${slow}`;
  }

  function renderDispatchSummary(res) {
    const modeBadge = $('dispatchModeBadge');
    modeBadge.textContent = res.mode === 'STABILIZE_FIRST' ? 'Quick Stop First' : 'Straight There';
    modeBadge.className = `badge ${res.mode === 'STABILIZE_FIRST' ? 'badge-amber' : 'badge-teal'}`;
    const p = res.primary;
    const b = res.backup;
    const levelLabel = res.level === 'L1' ? 'Very Urgent' : res.level === 'L2' ? 'Urgent' : 'Minor';
    $('dispatchSummary').innerHTML = `
      <div class="kpi-tile"><div class="label">Chosen Hospital (${levelLabel})</div><div class="val">${escapeHtml(p ? p.shortName : 'None')}</div><div class="sub">${p ? `Total score ${res.breakdown.effectiveScore}` : ''}</div></div>
      <div class="kpi-tile"><div class="label">Expected Arrival</div><div class="val">${res.totalMin} min <span class="small muted">vs ${res.naiveTotalMin} min nearest</span></div><div class="sub">Saves ${Math.max(0, res.minutesSavedVsNaive)} min</div></div>
      <div class="kpi-tile"><div class="label">Time Breakdown</div><div class="val" style="font-size:13px;">${res.breakdown.drive}m drive + ${res.breakdown.wait}m wait + ${res.breakdown.stale}m old info</div><div class="sub">Backup risk: +${res.breakdown.divert}</div></div>
      <div class="kpi-tile"><div class="label">Backup Hospital</div><div class="val">${escapeHtml(b ? b.shortName : 'None')}</div><div class="sub">${res.stopover ? `First stop: ${escapeHtml(res.stopover.shortName)}` : 'Ready if first does not reply'}</div></div>
    `;
    $('warningList').innerHTML = res.warnings.map((w) => `<div class="warn-item">${escapeHtml(w)}</div>`).join('');
  }

  function renderOutboundPreview(res) {
    $('outboundSmsText').textContent = res.smsText || '—';
    const len = (res.smsText || '').length;
    $('smsCharCount').textContent = `${len} / ${C.SMS_CONSTANTS.MAX_CHARS} chars`;
    $('smsCharCount').style.color = len <= C.SMS_CONSTANTS.MAX_CHARS ? 'var(--green)' : 'var(--red)';
  }

  function renderCorridorSvg(res) {
    const svg = $('corridorSvg');
    const lats = state.hospitals.map((h) => h.lat).concat([res.crashLoc.lat]);
    const lons = state.hospitals.map((h) => h.lon).concat([res.crashLoc.lon]);
    const minLat = Math.min(...lats) - 0.04, maxLat = Math.max(...lats) + 0.04;
    const minLon = Math.min(...lons) - 0.05, maxLon = Math.max(...lons) + 0.05;
    const W = 640, H = 270, padX = 48, padY = 30;
    const project = (pt) => ({
      x: Math.round(padX + ((pt.lon - minLon) / (maxLon - minLon || 1)) * (W - padX * 2)),
      y: Math.round(H - padY - ((pt.lat - minLat) / (maxLat - minLat || 1)) * (H - padY * 2)),
    });
    const highwayPts = [
      { lat: 20.125, lon: 85.485 }, { lat: 20.1815, lon: 85.6164 }, { lat: 20.2312, lon: 85.7751 },
      { lat: 20.2588, lon: 85.8261 }, { lat: 20.3185, lon: 85.8245 }, { lat: 20.4716, lon: 85.8878 }, { lat: 20.5762, lon: 85.9465 },
    ].map(project).map((p) => `${p.x},${p.y}`).join(' ');
    const crashPt = project(res.crashLoc);
    const parts = [
      `<polyline points="${highwayPts}" fill="none" stroke="#334155" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />`,
      `<polyline points="${highwayPts}" fill="none" stroke="#64748b" stroke-width="1.5" stroke-dasharray="8 8" />`,
      `<text x="16" y="22" fill="#94a3b8" font-size="11" font-family="ui-monospace, monospace">NH-16 KHORDHA → BHUBANESWAR → CUTTACK</text>`,
    ];
    if (res.backup) {
      const bp = project(res.backup);
      parts.push(`<line x1="${crashPt.x}" y1="${crashPt.y}" x2="${bp.x}" y2="${bp.y}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 5" opacity="0.7" />`);
    }
    if (res.mode === 'STABILIZE_FIRST' && res.stopover && res.primary) {
      const sp = project(res.stopover), pp = project(res.primary);
      parts.push(`<line x1="${crashPt.x}" y1="${crashPt.y}" x2="${sp.x}" y2="${sp.y}" stroke="#f59e0b" stroke-width="4" stroke-dasharray="7 4" />`);
      parts.push(`<line x1="${sp.x}" y1="${sp.y}" x2="${pp.x}" y2="${pp.y}" stroke="#2dd4bf" stroke-width="4" />`);
    } else if (res.primary) {
      const pp = project(res.primary);
      parts.push(`<line x1="${crashPt.x}" y1="${crashPt.y}" x2="${pp.x}" y2="${pp.y}" stroke="#2dd4bf" stroke-width="4" />`);
    }
    for (const c of res.rankedCandidates) {
      const pt = project(c.hospital);
      const isPrimary = res.primary && c.id === res.primary.id;
      const fill = c.freshnessTier === 'FRESH' ? '#16a34a' : c.freshnessTier === 'AGING' ? '#d97706' : '#dc2626';
      if (isPrimary) parts.push(`<circle cx="${pt.x}" cy="${pt.y}" r="16" fill="none" stroke="#2dd4bf" stroke-width="2" />`);
      parts.push(`<circle cx="${pt.x}" cy="${pt.y}" r="${isPrimary ? 10 : 6.5}" fill="${fill}" stroke="#fff" stroke-width="2" />`);
      const labelY = c.id === 'CAPITAL' ? pt.y + 18 : pt.y - 12;
      const anchor = pt.x > W - 115 ? 'end' : 'middle';
      parts.push(`<text x="${pt.x}" y="${labelY}" text-anchor="${anchor}" fill="${isPrimary ? '#5eead4' : '#e2e8f0'}" font-size="${isPrimary ? 11.5 : 10}" font-weight="${isPrimary ? 700 : 500}">${escapeHtml(c.shortName)}${c.hospital.ct === 0 ? ' (CT0)' : ''}</text>`);
    }
    parts.push(`<circle cx="${crashPt.x}" cy="${crashPt.y}" r="14" fill="#ef4444" opacity="0.28" />`);
    parts.push(`<circle cx="${crashPt.x}" cy="${crashPt.y}" r="6.5" fill="#ef4444" stroke="#fff" stroke-width="2" />`);
    parts.push(`<text x="${crashPt.x}" y="${crashPt.y + 22}" text-anchor="middle" fill="#fca5a5" font-size="11" font-weight="700">CRASH</text>`);
    svg.innerHTML = parts.join('');
  }

  function renderHospitalTable(res) {
    const capNames = { CT: 'CT Scan', NS: 'Brain Surgeon', BLD: 'Blood', ICU: 'ICU', PICU: 'Child Care', OB: 'Maternity' };
    $('hospitalTableBody').innerHTML = res.rankedCandidates
      .map((c) => {
        const h = c.hospital;
        const isPrimary = res.primary && c.id === res.primary.id;
        const isBackup = res.backup && c.id === res.backup.id;
        const tierBadge = c.freshnessTier === 'FRESH' ? 'badge-green' : c.freshnessTier === 'AGING' ? 'badge-amber' : 'badge-red';
        const tierWord = c.freshnessTier === 'FRESH' ? 'Recent' : c.freshnessTier === 'AGING' ? 'Older' : 'Out of date';
        const hospKind = h.tpl === 'L1' ? 'Full Trauma' : h.tpl === 'L2' ? 'District' : 'Local Clinic';
        const cap = (l, on) => `<span class="cap-chip ${on ? 'cap-on' : 'cap-off'}">${l}</span>`;
        const missText = c.missingCaps.map((k) => capNames[k] || k).join(', ');
        const st = isPrimary ? '<span class="badge badge-teal">Best Choice</span>' : isBackup ? '<span class="badge badge-amber">Backup</span>' : c.eligible ? '<span class="badge badge-muted">Ready</span>' : `<span class="badge badge-red">No ${escapeHtml(missText)}</span>`;
        return `<tr class="${isPrimary ? 'row-primary' : isBackup ? 'row-backup' : ''}">
          <td><strong>${escapeHtml(c.shortName)}</strong> <span class="badge badge-navy">${hospKind}</span></td>
          <td>${cap('CT Scan', h.ct > 0)}${cap('Surgeon', h.neuro > 0)}${cap('Blood', h.blood > 0)}${cap('ICU: ' + h.icuBeds, h.icuBeds > 0)}</td>
          <td><span class="badge ${tierBadge}">${tierWord} (${escapeHtml(c.heartbeatAgeText)})</span></td>
          <td>${c.driveMin} min</td><td>${c.erWaitMin} min</td>
          <td>+${c.stalenessPenalty} min</td><td>+${c.diversionRisk}</td>
          <td><strong>${c.effectiveScore}</strong></td><td>${st}</td>
        </tr>`;
      }).join('');
  }

  function renderOutbox() {
    const items = outbox.list();
    $('outboxCountBadge').textContent = `${items.length} waiting`;
    $('outboxCountBadge').className = `badge ${items.length > 0 ? 'badge-red' : 'badge-muted'}`;
    $('outboxList').innerHTML = items.length
      ? items.map((q) => `<div class="queue-item"><span class="mono">${escapeHtml(q.smsText)}</span><span class="badge badge-amber">Waiting</span></div>`).join('')
      : `<p class="muted small">No waiting messages. Choose <strong>No Signal</strong> above and send an alert to test saving messages offline.</p>`;
  }

  function renderSmsLog() {
    $('smsLogCount').textContent = `${state.smsLog.length} messages`;
    $('smsLogList').innerHTML = state.smsLog.length
      ? state.smsLog.map((it) => {
          const typeWord = it.type === 'ACK' ? 'Reply' : it.type === 'ESCALATION' ? 'Backup Alert' : it.type === 'HB' ? 'Update' : it.type === 'QUEUED' ? 'Saved' : 'Alert';
          const cls = it.type === 'ACK' ? 'badge-green' : it.type === 'ESCALATION' ? 'badge-red' : it.direction === 'INBOUND' ? 'badge-blue' : 'badge-navy';
          return `<div class="log-item"><div style="min-width:0;"><span class="badge ${cls}">${typeWord}</span> <span class="mono" style="word-break:break-all;">${escapeHtml(it.summary || it.raw || '')}</span></div><span class="muted mono">${escapeHtml((it.timestamp || '').slice(11, 19))}</span></div>`;
        }).join('')
      : '<p class="muted small">No messages sent yet.</p>';
  }

  function stopCountdown() {
    if (state.countdownHandle) { clearInterval(state.countdownHandle); state.countdownHandle = null; }
  }

  function renderAckState(ackState) {
    const badge = $('ackStateBadge'), txt = $('ackTimerText'), ackBtn = $('simulateAckBtn'), cancelBtn = $('cancelTimerBtn');
    if (!ackState) { badge.textContent = 'READY'; badge.className = 'badge badge-muted'; ackBtn.disabled = true; cancelBtn.disabled = true; return; }
    if (ackState.status === 'SENT_UNCONFIRMED') {
      badge.textContent = 'Waiting for Reply'; badge.className = 'badge badge-amber';
      ackBtn.disabled = false; cancelBtn.disabled = false; stopCountdown();
      const tick = () => {
        const rem = Math.max(0, Math.ceil((ackState.deadlineMs - Date.now()) / 1000));
        txt.textContent = `Waiting for ${ackState.hospitalId} to reply — calls backup in ${rem}s`;
      };
      tick();
      state.countdownHandle = setInterval(tick, 250);
    } else if (ackState.status === 'CONFIRMED') {
      stopCountdown();
      badge.textContent = 'Hospital Ready ✓'; badge.className = 'badge badge-green';
      ackBtn.disabled = true; cancelBtn.disabled = true;
      txt.textContent = `Great! ${ackState.hospitalId} confirmed the room is ready.`;
    } else if (ackState.status === 'ESCALATED_UNCONFIRMED') {
      stopCountdown();
      badge.textContent = 'No Reply — Backup Alerted'; badge.className = 'badge badge-red';
      ackBtn.disabled = false; cancelBtn.disabled = true;
      txt.textContent = `No reply yet. Called backup phone & kept ${ackState.backupName || 'backup hospital'} ready.`;
      appendLog({ direction: 'SYSTEM', type: 'ESCALATION', refId: ackState.refId, summary: `No reply for #${ackState.refId} — backup phone alerted.` });
      apiPost('/api/sms/ack', { refId: ackState.refId, hospitalId: ackState.hospitalId, backupId: ackState.backupId, action: 'escalate' });
      showBanner(`No reply from ${ackState.hospitalId} — calling their backup phone and keeping ${ackState.backupName || 'the next hospital'} ready!`, 'warn');
    }
  }

  function sendOutboundSmsNow(payload, isFlushed) {
    appendLog({ direction: 'OUTBOUND', type: 'RT1', refId: payload.refId, raw: payload.smsText, summary: isFlushed ? `Flushed (#${payload.refId})` : `Sent (#${payload.refId})` });
    apiPost('/api/sms/outbound', Object.assign({ flushedFromQueue: Boolean(isFlushed) }, payload));
    if (state.ackTracker) state.ackTracker.cancel();
    const timeoutMs = state.ackMode === 'demo' ? C.SMS_CONSTANTS.ACK_DEMO_TIMEOUT_MS : C.SMS_CONSTANTS.ACK_REAL_TIMEOUT_MS;
    state.ackTracker = S.createAckTracker(payload, { timeoutMs, onStateChange: renderAckState });
    state.ackTracker.start();
  }

  function handleDispatchClick() {
    state.refCounter += 1;
    recomputeAndRender(false);
    const res = state.lastDispatch;
    if (!res || !res.primary) return;
    const payload = {
      refId: res.refId, hospitalId: res.primary.id, hospitalName: res.primary.shortName,
      backupId: res.backup ? res.backup.id : null, backupName: res.backup ? res.backup.shortName : null,
      backupPhone: res.primary.backupPhone || null, smsText: res.smsText,
    };
    if (state.signal === 'DEAD_ZONE') {
      outbox.enqueue(payload);
      renderOutbox();
      appendLog({ direction: 'OUTBOUND', type: 'QUEUED', refId: payload.refId, raw: payload.smsText, summary: 'Saved on phone — waiting for signal' });
      showBanner(`No phone signal right now — message #${payload.refId} is safely saved and will send automatically when signal comes back.`, 'warn');
      return;
    }
    showBanner(`Alert #${res.refId} sent to ${res.primary.shortName}!`, 'ok');
    sendOutboundSmsNow(payload, false);
  }

  function handleSignalChange(newSignal, silent) {
    const prev = state.signal;
    state.signal = newSignal;
    document.querySelectorAll('[data-signal]').forEach((b) => b.classList.toggle('active', b.dataset.signal === newSignal));
    if (!silent && prev === 'DEAD_ZONE' && newSignal !== 'DEAD_ZONE') {
      const flushed = outbox.flush((it) => appendLog({ direction: 'OUTBOUND', type: 'RT1', refId: it.refId, raw: it.smsText, summary: 'Sent when signal returned' }));
      renderOutbox();
      if (flushed.length > 0) {
        apiPost('/api/state/sync', { messages: flushed });
        const last = flushed[flushed.length - 1];
        sendOutboundSmsNow({ refId: last.refId, hospitalId: last.hospitalId, hospitalName: last.hospitalId, smsText: last.smsText }, true);
        showBanner(`Signal is back! Sent ${flushed.length} waiting message(s) automatically.`, 'ok');
      }
    }
    updateReplayPreview();
  }

  async function handleInboundSmsSubmit(raw) {
    const fb = $('parserFeedback');
    const localRes = S.parseInboundSMS(raw, state.hospitals, Date.now());
    if (!localRes.ok) { fb.textContent = localRes.error; fb.className = 'parser-feedback parser-err'; return; }
    const srv = await apiPost('/api/sms/inbound', { raw });
    if (localRes.type === 'HB') {
      state.hospitals = srv && srv.ok && Array.isArray(srv.data.hospitals)
        ? srv.data.hospitals
        : state.hospitals.map((h) => (h.id === localRes.hospitalId ? localRes.updatedHospital : h));
      saveLocalJson(C.SMS_CONSTANTS.HOSPITALS_STORAGE_KEY, state.hospitals);
      appendLog({ direction: 'INBOUND', type: 'HB', hospitalId: localRes.hospitalId, raw: localRes.raw, summary: localRes.summary });
      fb.textContent = localRes.summary; fb.className = 'parser-feedback parser-ok';
      recomputeAndRender(true);
    } else if (localRes.type === 'ACK') {
      appendLog({ direction: 'INBOUND', type: 'ACK', hospitalId: localRes.hospitalId, refId: localRes.refId, raw: localRes.raw, summary: localRes.summary });
      if (state.ackTracker) state.ackTracker.confirm(localRes);
      fb.textContent = localRes.summary; fb.className = 'parser-feedback parser-ok';
    }
  }

  function renderSurge() {
    const l1 = Number($('surgeL1').value), l2 = Number($('surgeL2').value), l3 = Number($('surgeL3').value);
    $('surgeL1Val').textContent = l1; $('surgeL2Val').textContent = l2; $('surgeL3Val').textContent = l3;
    const forceCt0 = $('surgeAllCtZero').checked, forceStale = $('surgeAllStale').checked;
    const surgeHosps = state.hospitals.map((h) => {
      const c = Object.assign({}, h);
      if (forceCt0) c.ct = 0;
      if (forceStale) c.lastHeartbeatTs = new Date(Date.now() - 8 * 3600000).toISOString();
      return c;
    });
    const res = E.allocateSurge(E.buildSurgeVictims({ L1: l1, L2: l2, L3: l3 }), surgeHosps, state.env, { crashLoc: state.crashLoc });
    const edgeEl = $('surgeEdgeBanner');
    if (res.edgeFlags.length) { edgeEl.textContent = res.edgeFlags.join(' | '); edgeEl.classList.remove('hidden'); }
    else edgeEl.classList.add('hidden');
    const n = res.naive, r = res.rightTrauma;
    $('surgeCompareGrid').innerHTML = `
      <div class="compare-card compare-naive"><h3>Sending Everyone to ${escapeHtml(res.naiveTarget)} <span class="badge badge-red">Crowded</span></h3>
        <div class="compare-stats">
          <div class="compare-stat"><div class="big">${n.withinGoldenHour}/${n.totalVictims}</div><div class="lbl">Inside 60 min (${n.goldenHourPct}%)</div></div>
          <div class="compare-stat"><div class="big">${n.breachedGoldenHour}</div><div class="lbl">Too Late</div></div>
          <div class="compare-stat"><div class="big">${n.maxCtWaitMin}m</div><div class="lbl">Longest Wait</div></div>
          <div class="compare-stat"><div class="big">${n.medianTotalMin}m</div><div class="lbl">Typical Time</div></div>
        </div></div>
      <div class="compare-card compare-rt"><h3>RightTrauma Shared Plan <span class="badge badge-teal">+${res.deltaGoldenHourSaved} More Saved</span></h3>
        <div class="compare-stats">
          <div class="compare-stat"><div class="big">${r.withinGoldenHour}/${r.totalVictims}</div><div class="lbl">Inside 60 min (${r.goldenHourPct}%)</div></div>
          <div class="compare-stat"><div class="big">${r.breachedGoldenHour}</div><div class="lbl">Too Late</div></div>
          <div class="compare-stat"><div class="big">${r.maxCtWaitMin}m</div><div class="lbl">Longest Wait (-${res.deltaMaxWaitReductionMin}m)</div></div>
          <div class="compare-stat"><div class="big">${r.medianTotalMin}m</div><div class="lbl">Typical Time</div></div>
        </div></div>`;
    const maxA = Math.max(1, ...r.hospitalLoads.map((h) => h.assignedCount));
    $('surgeLoadBars').innerHTML = r.hospitalLoads.map((h) => {
      const w = (cnt) => `${Math.round((cnt / maxA) * 100)}%`;
      return `<div class="load-row"><div><strong>${escapeHtml(h.shortName)}</strong></div>
        <div class="load-track"><div class="seg-l1" style="width:${w(h.l1)}"></div><div class="seg-l2" style="width:${w(h.l2)}"></div><div class="seg-l3" style="width:${w(h.l3)}"></div></div>
        <div class="small">${h.assignedCount} people · ${h.finalErWaitMin}m</div></div>`;
    }).join('');
    $('surgeVictimBody').innerHTML = r.assignments.map((a, i) => {
      const na = n.assignments[i];
      const lbl = a.level === 'L1' ? 'Very Urgent' : a.level === 'L2' ? 'Serious' : 'Minor';
      const badge = a.level === 'L1' ? 'badge-red' : a.level === 'L2' ? 'badge-amber' : 'badge-teal';
      return `<tr><td>Person ${i + 1}</td><td><span class="badge ${badge}">${lbl}</span></td>
        <td>${escapeHtml(na.hospitalShortName)} · <strong style="color:${na.withinGoldenHour ? 'var(--green)' : 'var(--red)'}">${na.totalMin} min</strong></td>
        <td>${escapeHtml(a.hospitalShortName)} · <strong style="color:${a.withinGoldenHour ? 'var(--green)' : 'var(--red)'}">${a.totalMin} min</strong></td></tr>`;
    }).join('');
  }

  function renderCoverageGap() {
    const opts = {
      sampleCount: 35,
      repositionAls: $('gapAlsToggle').checked,
      addChcBlood: $('gapChcToggle').checked,
    };
    const base = G.analyzeCorridor(state.hospitals, state.env, { sampleCount: 35 });
    const curr = G.analyzeCorridor(state.hospitals, state.env, opts);
    $('gapSvgWrap').innerHTML = G.renderGapSvg(curr);
    $('gapStatsRow').innerHTML = `
      <div class="kpi-tile"><div class="label">Green (Fast, 40 min or less)</div><div class="val" style="color:var(--green)">${curr.km.green} km</div><div class="sub">${curr.counts.green} of ${curr.sampleCount} road spots</div></div>
      <div class="kpi-tile"><div class="label">Yellow (Quick Stop First)</div><div class="val" style="color:var(--amber)">${curr.km.amber} km</div><div class="sub">${curr.counts.amber} of ${curr.sampleCount} road spots</div></div>
      <div class="kpi-tile"><div class="label">Red (Too Slow, over 60 min)</div><div class="val" style="color:var(--red)">${curr.km.red} km</div><div class="sub">${curr.counts.red} of ${curr.sampleCount} road spots</div></div>
    `;
    $('cmoPolicyBanner').textContent = G.buildCmoRecommendation(base, curr, opts);
  }

  function renderBenchmarks() {
    const d = state.benchData || EMBEDDED_BENCHMARK;
    $('benchMeta').textContent = `${d.runs} practice crashes tested on NH-16 so you can check the numbers fairly.`;
    const rows = [
      ['Nearest Clinic First', d.policies.naive_nearest],
      ['Always Big Hospital', d.policies.always_l1],
      ['RightTrauma', d.policies.right_trauma],
    ];
    $('benchTableWrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Method</th><th>Typical Time</th><th>Slowest 5%</th><th>Reached in 60 Min (range)</th><th>Sent to Wrong Hospital</th><th>Wrong Trips Stopped</th><th>Sent More Care Than Needed</th></tr></thead>
        <tbody>
          ${rows.map(([label, r]) => `<tr class="${label === 'RightTrauma' ? 'row-primary' : ''}">
            <td><strong>${label}</strong></td>
            <td>${r.medianMin} min</td>
            <td>${r.p95Min} min</td>
            <td><strong>${r.goldenHourPct}%</strong> <span class="muted">(${r.goldenHourCi95[0]}–${r.goldenHourCi95[1]}%)</span></td>
            <td>${r.referralLoopPct}%</td>
            <td>${label === 'Nearest Clinic First' ? '—' : `${r.referralReductionPct}% fewer`}</td>
            <td>${r.overTriagePct}%</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
    $('failureChartWrap').innerHTML = B.renderFailureCurveSvg(d);
    const simpleAssumptions = [
      'Crash spots are picked evenly along the NH-16 Khordha–Bhubaneswar–Cuttack highway.',
      'Rain and night make ambulances drive slower than on a clear day.',
      'Clinic waiting, first-aid stop, and re-check times are realistic demo estimates.',
      'When a hospital forgets to update its status, the test checks if a surprise detour happens.',
      'When there is no phone signal, the test adds extra room-prep delay because the warning arrived late.',
    ];
    $('assumptionsList').innerHTML = simpleAssumptions.map((a) => `<li>${escapeHtml(a)}</li>`).join('');
  }

  function updateReplayPreview() {
    const url = B.buildReplayUrl({
      seed: $('seedInput').value || state.seed,
      rain: state.env.rain,
      night: state.env.night,
      staleRate: state.staleRate,
      lang: state.lang,
      deadZone: state.signal === 'DEAD_ZONE',
      scenario: state.scenarioId,
      tab: state.tab,
    });
    if ($('replayUrlPreview')) $('replayUrlPreview').value = url;
    return url;
  }

  function copyReplayLink() {
    const url = updateReplayPreview();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => showBanner('Share link copied! Anyone who opens it sees this exact test.', 'ok')).catch(() => showBanner(url, 'ok'));
    } else {
      showBanner(`Share link: ${url}`, 'ok');
    }
  }

  // Policy Modal (#3)
  function openPolicyModal() {
    if (!state.lastPolicyPacket) recomputeAndRender(false);
    $('policyModalBody').innerHTML = P.renderPolicyModalHtml(state.lastPolicyPacket);
    $('policyModal').classList.remove('hidden');
    $('downloadEdarBtn').onclick = () => P.downloadEdarJson(state.lastPolicyPacket);
    $('copyEdarBtn').onclick = () => {
      const txt = JSON.stringify(state.lastPolicyPacket.edarJson, null, 2);
      if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
      $('copyEdarBtn').textContent = 'Copied!';
      setTimeout(() => { $('copyEdarBtn').textContent = 'Copy'; }, 1200);
    };
    $('printReceiptBtn').onclick = () => window.print();
  }

  function switchTab(tabId) {
    state.tab = tabId;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
    if (tabId === 'surge') renderSurge();
    if (tabId === 'coverage') renderCoverageGap();
    if (tabId === 'benchmarks') renderBenchmarks();
    updateReplayPreview();
  }

  async function initData() {
    $('contractVersion').textContent = C.CONTRACT_VERSION;
    try {
      const res = await fetch('/api/hospitals', { cache: 'no-store' });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      state.hospitals = data.hospitals || [];
      setServerBadge(true);
      const logRes = await fetch('/api/sms/log', { cache: 'no-store' });
      if (logRes.ok) state.smsLog = ((await logRes.json()).log || []).slice().reverse();
    } catch (_) {
      setServerBadge(false);
      const saved = loadLocalJson(C.SMS_CONSTANTS.HOSPITALS_STORAGE_KEY, null);
      state.hospitals = Array.isArray(saved) && saved.length ? saved : C.hydrateSeedHospitals(EMBEDDED_SEED, Date.now());
      state.smsLog = loadLocalJson(C.SMS_CONSTANTS.SMS_LOG_STORAGE_KEY, []);
    }
    try {
      const bRes = await fetch('data/benchmark_results.json', { cache: 'no-store' });
      if (bRes.ok) state.benchData = await bRes.json();
    } catch (_) { /* keep embedded fallback */ }

    applyUrlParams();
    applyLanguage();
    switchTab(state.tab);
    recomputeAndRender(false);
    renderOutbox();
    renderSmsLog();
    renderBenchmarks();
    startPanicTimer();
  }

  async function handleResetAll() {
    if (state.ackTracker) state.ackTracker.cancel();
    stopCountdown();
    outbox.clear();
    state.smsLog = [];
    state.diversionEvents = [];
    saveLocalJson(C.SMS_CONSTANTS.SMS_LOG_STORAGE_KEY, []);
    const srv = await apiPost('/api/hospitals/reset', {});
    state.hospitals = srv && srv.ok && Array.isArray(srv.data.hospitals) ? srv.data.hospitals : C.hydrateSeedHospitals(EMBEDDED_SEED, Date.now());
    saveLocalJson(C.SMS_CONSTANTS.HOSPITALS_STORAGE_KEY, state.hospitals);
    applyScenario('ramesh_direct', true);
    renderAckState(null);
    renderOutbox();
    renderSmsLog();
    renderTriageCards();
    recomputeAndRender(false);
    showBanner('Demo reset to default NH-16 seed data.', 'ok');
  }

  function wireEvents() {
    document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { state.lang = b.dataset.lang; applyLanguage(); }));
    document.querySelectorAll('[data-signal]').forEach((b) => b.addEventListener('click', () => handleSignalChange(b.dataset.signal, false)));
    document.querySelectorAll('[data-ackmode]').forEach((b) => b.addEventListener('click', () => {
      state.ackMode = b.dataset.ackmode;
      document.querySelectorAll('[data-ackmode]').forEach((x) => x.classList.toggle('active', x.dataset.ackmode === state.ackMode));
    }));
    document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

    $('toggleRain').addEventListener('change', (e) => { state.env.rain = e.target.checked; recomputeAndRender(false); });
    $('toggleNight').addEventListener('change', (e) => { state.env.night = e.target.checked; recomputeAndRender(false); });
    $('scenarioSelect').addEventListener('change', (e) => { applyScenario(e.target.value, true); renderTriageCards(); renderPanicBar(); recomputeAndRender(false); });

    $('speakBtn').addEventListener('click', () => { T.speakPrompt(state.lang); $('stopSpeakBtn').classList.remove('hidden'); });
    $('stopSpeakBtn').addEventListener('click', () => { T.stopSpeech(); $('stopSpeakBtn').classList.add('hidden'); });
    $('restartPanicBtn').addEventListener('click', startPanicTimer);

    ['emtUnhelmeted', 'emtPediatric', 'emtPregnant', 'emtSpine', 'emtHr', 'emtSbp'].forEach((id) =>
      $(id).addEventListener('input', () => recomputeAndRender(false))
    );
    $('demoShockBtn').addEventListener('click', () => {
      $('emtHr').value = 120;
      $('emtSbp').value = 100;
      state.triageAnswers = { conscious: 'yes', breathing: 'yes', bleeding: 'no', highEnergy: 'no' };
      renderTriageCards();
      recomputeAndRender(false);
    });

    $('heroDispatchBtn').addEventListener('click', handleDispatchClick);
    $('dispatchBtn').addEventListener('click', handleDispatchClick);
    $('heroPolicyBtn').addEventListener('click', openPolicyModal);
    $('openPolicyFromMapBtn').addEventListener('click', openPolicyModal);
    $('closePolicyBtn').addEventListener('click', () => $('policyModal').classList.add('hidden'));
    $('policyModal').addEventListener('click', (e) => { if (e.target === $('policyModal')) $('policyModal').classList.add('hidden'); });

    $('simulateAckBtn').addEventListener('click', () => {
      if (!state.ackTracker) return;
      const st = state.ackTracker.getState();
      const raw = S.formatAckSMS(st.hospitalId, st.refId, 'BAY2', 'CT-OK');
      $('inboundSmsInput').value = raw;
      handleInboundSmsSubmit(raw);
    });
    $('cancelTimerBtn').addEventListener('click', () => {
      if (state.ackTracker) state.ackTracker.cancel();
      stopCountdown();
      $('ackStateBadge').textContent = 'Stopped'; $('ackStateBadge').className = 'badge badge-muted';
      $('ackTimerText').textContent = 'Reply check stopped.';
      $('simulateAckBtn').disabled = true; $('cancelTimerBtn').disabled = true;
    });

    $('inboundSmsForm').addEventListener('submit', (e) => { e.preventDefault(); handleInboundSmsSubmit($('inboundSmsInput').value); });
    document.querySelectorAll('.chip-btn[data-sms]').forEach((b) => b.addEventListener('click', () => {
      $('inboundSmsInput').value = b.dataset.sms;
      handleInboundSmsSubmit(b.dataset.sms);
    }));

    ['surgeL1', 'surgeL2', 'surgeL3', 'surgeAllCtZero', 'surgeAllStale'].forEach((id) => $(id).addEventListener('input', renderSurge));
    $('surgePresetBtn').addEventListener('click', () => {
      $('surgeL1').value = 2; $('surgeL2').value = 4; $('surgeL3').value = 4;
      $('surgeAllCtZero').checked = false; $('surgeAllStale').checked = false;
      renderSurge();
    });

    $('gapAlsToggle').addEventListener('change', renderCoverageGap);
    $('gapChcToggle').addEventListener('change', renderCoverageGap);
    $('seedInput').addEventListener('input', updateReplayPreview);
    $('copyReplayBtn').addEventListener('click', copyReplayLink);
    $('copyReplayBtn2').addEventListener('click', copyReplayLink);
    $('resetAllBtn').addEventListener('click', handleResetAll);
  }

  window.RightTrauma = {
    getState: () => ({
      lang: state.lang,
      tab: state.tab,
      env: Object.assign({}, state.env),
      signal: state.signal,
      hospitals: state.hospitals.slice(),
      lastDispatch: state.lastDispatch,
      lastPolicyPacket: state.lastPolicyPacket,
      outboxSize: outbox.size(),
      serverOnline: state.serverOnline,
    }),
    getContract: () => C,
    getEngine: () => E,
    getSMS: () => S,
    getTriage: () => T,
    getPolicy: () => P,
    getCoverage: () => G,
    getBenchmarks: () => B,
    injectSMS: handleInboundSmsSubmit,
    openPolicyModal,
  };

  wireEvents();
  initData();
})();
