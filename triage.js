/* RightTrauma — Naresh Modules: #5 Waterfall Bar, #6 EN/Odia Pictograms & Audio, #7 108 EMT Clinical Mode
 * Pure zero-dependency JS (works in browser and Node for unit testing).
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
  root.RightTraumaTriage = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // #6 Lightweight EN / ଓଡ଼ିଆ (Odia) I18N dictionary
  const I18N = {
    en: {
      langLabel: 'EN',
      heroStepTitle: 'Crash assessment',
      heroStepSub: 'Tap what you see; unsure answers default to urgent trauma care',
      qConscious: '1. Is the person awake?',
      qBreathing: '2. Are they breathing?',
      qBleeding: '3. Heavy bleeding?',
      qHighEnergy: '4. High-speed or severe impact?',
      yes: 'Yes',
      no: 'No',
      notSure: 'Not sure',
      speakBtn: 'Listen',
      stopSpeak: 'Stop',
      panicIdle: '10s safety timer — defaults to urgent care if no tap',
      panicCounting: (s) => `No tap yet — choosing urgent care in ${s}s`,
      panicTriggered: 'No tap after 10s — defaulted to urgent care',
      uncertainNote: 'Marked unsure — defaulted to urgent care',
      emtToggle: 'Ambulance crew clinical checks',
      emtHint: 'Optional trauma flags and vitals included in the outbound SMS',
      emtUnhelmeted: 'Bike crash without helmet',
      emtPediatric: 'Child under 12 years',
      emtPregnant: 'Pregnant woman',
      emtSpine: 'Possible neck or back injury',
      emtVitals: 'Shock Index (HR ÷ SBP)',
      siNormal: 'Vitals within normal range',
      siWarn: 'Shock Index above 0.90 — upgraded to Level 1 trauma care',
      dispatchCta: 'Send alert to hospital',
      policyCta: 'Treatment & helper receipt',
      waterfallTitle: 'Golden-hour time comparison',
      waterfallSub: 'Same crash, two paths — toggle rain or night above to inspect sensitivity',
      waterfallNaive: 'Nearest clinic',
      waterfallRT: 'RightTrauma',
      waterfallLimit: '60-MINUTE SAFE LIMIT',
      waterfallFootnote: 'Clinic wait and transfer times are sample estimates.',
      directLabel: 'Direct route',
      stabilizeLabel: 'Stabilize first',
      erLabel: 'Care',
      intakeLabel: 'Wait',
      transferLabel: '2nd trip',
      reTriageLabel: 'Re-check',
      savedInside: (m) => `${m}m spare`,
      missedBy: (m) => `${m}m late`,
      tabTriage: 'Quick check',
      tabMap: 'Map & SMS',
      tabSurge: 'Mass casualty',
      tabGap: 'Corridor coverage',
      tabBench: 'Benchmarks',
    },
    or: {
      langLabel: 'ଓଡ଼ିଆ',
      heroStepTitle: 'ଦୁର୍ଘଟଣା ଯାଞ୍ଚ',
      heroStepSub: 'ଯାହା ଦେଖୁଛନ୍ତି ଟ୍ୟାପ୍ କରନ୍ତୁ — ନିଶ୍ଚିତ ନଥିଲେ ଜରୁରୀ ଚିକିତ୍ସା ବଛାଯିବ',
      qConscious: '୧. ରୋଗୀ ଚେତନ ଅଛନ୍ତି କି?',
      qBreathing: '୨. ନିଶ୍ୱାସ ନେଉଛନ୍ତି କି?',
      qBleeding: '୩. ପ୍ରବଳ ରକ୍ତସ୍ରାବ ହେଉଛି କି?',
      qHighEnergy: '୪. ଜୋରରେ ଧକ୍କା ବା ଗୁରୁତର ଦୁର୍ଘଟଣା କି?',
      yes: 'ହଁ',
      no: 'ନା',
      notSure: 'ଜାଣିନାହିଁ',
      speakBtn: 'ଶୁଣନ୍ତୁ',
      stopSpeak: 'ବନ୍ଦ କରନ୍ତୁ',
      panicIdle: '୧୦ ସେକେଣ୍ଡ ସୁରକ୍ଷା ଟାଇମର — ଟ୍ୟାପ୍ ନକଲେ ଜରୁରୀ ଚିକିତ୍ସା ବାଛିବ',
      panicCounting: (s) => `ଉତ୍ତର ନ ମିଳିଲେ ${s} ସେକେଣ୍ଡରେ ଜରୁରୀ ଚିକିତ୍ସା ବାଛିବ`,
      panicTriggered: '୧୦ ସେକେଣ୍ଡ ହେଲା — ଜରୁରୀ ଚିକିତ୍ସା ବାଛାଗଲା',
      uncertainNote: 'ଜାଣିନାହିଁ ଚୟନ — ସୁରକ୍ଷିତ ଭାବେ ଜରୁରୀ ହସ୍ପିଟାଲକୁ ପଠାଯାଉଛି',
      emtToggle: 'ଆମ୍ବୁଲାନ୍ସ କର୍ମଚାରୀଙ୍କ ପାଇଁ ଅଧିକ ଯାଞ୍ଚ',
      emtHint: 'ଇଚ୍ଛାଧୀନ ଯାଞ୍ଚ — ଛୋଟ ମେସେଜ୍‌ରେ ହସ୍ପିଟାଲକୁ ପଠାଯାଏ',
      emtUnhelmeted: 'ହେଲମେଟ୍ ବିନା ବାଇକ୍ ଦୁର୍ଘଟଣା',
      emtPediatric: 'ଶିଶୁ (୧୨ ବର୍ଷରୁ କମ୍)',
      emtPregnant: 'ଗର୍ଭବତୀ ମହିଳା',
      emtSpine: 'ବେକ ବା ପିଠି ଆଘାତ ସନ୍ଦେହ',
      emtVitals: 'ଭିତର ରକ୍ତସ୍ରାବ ଯାଞ୍ଚ (ହୃଦସ୍ପନ୍ଦନ ÷ ରକ୍ତଚାପ)',
      siNormal: 'ଏବେ ସବୁ ଠିକ୍ ଲାଗୁଛି',
      siWarn: 'ଭିତର ରକ୍ତସ୍ରାବ ସନ୍ଦେହ — ଜରୁରୀ ହସ୍ପିଟାଲକୁ ଉନ୍ନୀତ',
      dispatchCta: 'ହସ୍ପିଟାଲକୁ ସୂଚନା ପଠାନ୍ତୁ',
      policyCta: 'ମାଗଣା ଚିକିତ୍ସା ଓ ସହାୟକ ରସିଦ୍',
      waterfallTitle: 'ସୁବର୍ଣ୍ଣ-ଘଣ୍ଟା ସମୟ ତୁଳନା',
      waterfallSub: 'ଏକଇ ଦୁର୍ଘଟଣା, ଦୁଇଟି ରାସ୍ତା — ବର୍ଷା ଓ ରାତିରେ ପରିବର୍ତ୍ତନ ଦେଖନ୍ତୁ',
      waterfallNaive: 'ପାଖ କ୍ଲିନିକ୍',
      waterfallRT: 'RightTrauma',
      waterfallLimit: '୬୦ ମିନିଟ୍ ସୁରକ୍ଷିତ ସୀମା',
      waterfallFootnote: 'କ୍ଲିନିକ୍ ଅପେକ୍ଷା ଓ ଯାତ୍ରା ସମୟ ନମୁନା ଅନୁମାନ ଅଟେ ।',
      directLabel: 'ସିଧା ରାସ୍ତା',
      stabilizeLabel: 'ପ୍ରଥମେ ପ୍ରାଥମିକ ଚିକିତ୍ସା',
      erLabel: 'ଚିକିତ୍ସା',
      intakeLabel: 'ଅପେକ୍ଷା',
      transferLabel: '୨ୟ ଯାତ୍ରା',
      reTriageLabel: 'ପୁନଃ ଯାଞ୍ଚ',
      savedInside: (m) => `${m}ମି ବାକି`,
      missedBy: (m) => `${m}ମି ବିଳମ୍ବ`,
      tabTriage: 'ସହଜ ଯାଞ୍ଚ',
      tabMap: 'ମ୍ୟାପ୍ ଓ ମେସେଜ୍',
      tabSurge: 'ବସ୍ ଦୁର୍ଘଟଣା',
      tabGap: 'ରାସ୍ତା ସୁରକ୍ଷା ମ୍ୟାପ୍',
      tabBench: 'ପରୀକ୍ଷା ଫଳାଫଳ',
    },
  };

  function getText(lang) {
    return I18N[lang] || I18N.en;
  }

  // Uniform 1.5px stroke clinical pictograms (warm paper tile, single subtle accent)
  const PICTOGRAMS = {
    conscious: `<svg viewBox="0 0 40 40" width="40" height="40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#efe9df" />
      <circle cx="20" cy="15" r="5" stroke="#1f1b16" stroke-width="1.5" />
      <path d="M11 30c0-4.4 4-8 9-8s9 3.6 9 8" stroke="#1f1b16" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="18.2" cy="14.5" r="0.9" fill="#1f1b16" />
      <circle cx="21.8" cy="14.5" r="0.9" fill="#1f1b16" />
    </svg>`,
    breathing: `<svg viewBox="0 0 40 40" width="40" height="40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#efe9df" />
      <path d="M20 10v9" stroke="#1f1b16" stroke-width="1.5" stroke-linecap="round" />
      <path d="M20 16c-5 0-9 3.5-9 9.5 0 2.5 1.8 4.5 4.2 4.5 2.4 0 3.8-1.6 3.8-4.2V17" stroke="#0f6e66" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M20 16c5 0 9 3.5 9 9.5 0 2.5-1.8 4.5-4.2 4.5-2.4 0-3.8-1.6-3.8-4.2V17" stroke="#0f6e66" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>`,
    bleeding: `<svg viewBox="0 0 40 40" width="40" height="40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#efe9df" />
      <path d="M20 10s-8 9.2-8 14.5a8 8 0 0 0 16 0C28 19.2 20 10 20 10z" stroke="#c42b2b" stroke-width="1.5" stroke-linejoin="round" fill="rgba(196,43,43,0.12)" />
      <path d="M16.5 25a3.5 3.5 0 0 0 3.5 3.5" stroke="#c42b2b" stroke-width="1.5" stroke-linecap="round" />
    </svg>`,
    highEnergy: `<svg viewBox="0 0 40 40" width="40" height="40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#efe9df" />
      <path d="M21 9l-8 12h7l-1 10 8-12h-7l1-10z" stroke="#b45309" stroke-width="1.5" stroke-linejoin="round" fill="rgba(180,83,9,0.12)" />
    </svg>`,
  };

  // Progressive Web Speech Audio prompt (graceful offline degradation)
  function speakPrompt(lang, textOverride) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return { ok: false, reason: 'Speech synthesis unavailable in this browser.' };
    }
    try {
      window.speechSynthesis.cancel();
      const t = getText(lang);
      const phrase =
        textOverride ||
        (lang === 'or'
          ? 'ଦୁର୍ଘଟଣା ସହାୟତା। ରୋଗୀ ଚେତନ ଅଛନ୍ତି କି? ନିଶ୍ୱାସ ନେଉଛନ୍ତି କି? ପ୍ରବଳ ରକ୍ତସ୍ରାବ ହେଉଛି କି? ଜାଣି ନଥିଲେ ଜାଣିନାହିଁ ଟ୍ୟାପ୍ କରନ୍ତୁ।'
          : `${t.qConscious} ${t.qBreathing} ${t.qBleeding} If unsure, tap Not Sure for safe care.`);
      const utter = new SpeechSynthesisUtterance(phrase);
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      if (lang === 'or') {
        const orVoice = voices.find((v) => /^or(-|$)/i.test(v.lang));
        const hiVoice = voices.find((v) => /^hi(-|$)/i.test(v.lang));
        if (orVoice) {
          utter.voice = orVoice;
          utter.lang = orVoice.lang;
        } else if (hiVoice) {
          utter.voice = hiVoice;
          utter.lang = hiVoice.lang;
          utter.text = 'सड़क दुर्घटना सहायता। क्या घायल व्यक्ति होश में है? क्या सांस चल रही है? क्या भारी खून बह रहा है?';
        } else {
          utter.lang = 'en-IN';
          utter.text = 'Road crash help. Is the person awake? Breathing? Heavy bleeding? Tap Not Sure if uncertain.';
        }
      } else {
        const enVoice = voices.find((v) => /^en-IN/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang));
        if (enVoice) utter.voice = enVoice;
        utter.lang = enVoice ? enVoice.lang : 'en-US';
      }
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
      return { ok: true, lang: utter.lang };
    } catch (err) {
      return { ok: false, reason: String(err) };
    }
  }

  function stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) { /* ignore */ }
    }
  }

  // Shock Index helper (Feature #7)
  function computeShockIndex(hr, sbp) {
    const h = Number(hr);
    const s = Number(sbp);
    if (!Number.isFinite(h) || !Number.isFinite(s) || h <= 0 || s <= 0) {
      return { value: null, alert: false, severity: 'NONE' };
    }
    const si = Math.round((h / s) * 100) / 100;
    return {
      value: si,
      alert: si > 0.9,
      severity: si >= 1.2 ? 'CRITICAL' : si > 0.9 ? 'WARNING' : 'NORMAL',
    };
  }

  // #5 Pure SVG/CSS 60-Minute Golden-Hour Waterfall Bar HTML generator (zero chart library!)
  function renderWaterfallHtml(dispatchResult, lang) {
    const t = getText(lang);
    if (!dispatchResult) return '';
    const nb = dispatchResult.naiveBreakdown || {};
    const bd = dispatchResult.breakdown || {};
    const maxMin = Math.max(85, dispatchResult.naiveTotalMin || 0, dispatchResult.totalMin || 0, 65);
    const pct = (m) => `${Math.max(0, (m / maxMin) * 100).toFixed(2)}%`;
    const limitPct = `${((60 / maxMin) * 100).toFixed(2)}%`;

    // Build Naive segments (neutral warm stone ramp)
    const naiveSegs = [];
    if (nb.wrongDoor) {
      naiveSegs.push({ label: `Drive ${nb.driveToClinicMin}m`, min: nb.driveToClinicMin, color: '#d8d0c3', text: '#1f1b16' });
      naiveSegs.push({ label: `${t.intakeLabel} ${nb.intakeMin}m`, min: nb.intakeMin, color: '#c2b9aa', text: '#1f1b16' });
      naiveSegs.push({ label: `${t.transferLabel} ${nb.secondTransferMin}m`, min: nb.secondTransferMin, color: '#9a8f7f', text: '#fdfbf7' });
      naiveSegs.push({ label: `${t.reTriageLabel} ${nb.reTriageMin}m`, min: nb.reTriageMin, color: '#7b7266', text: '#fdfbf7' });
    } else {
      naiveSegs.push({ label: `Drive ${nb.driveToClinicMin}m`, min: nb.driveToClinicMin, color: '#d8d0c3', text: '#1f1b16' });
      naiveSegs.push({ label: `${t.erLabel} ${nb.intakeMin}m`, min: nb.intakeMin, color: '#c2b9aa', text: '#1f1b16' });
    }

    // Build RightTrauma segments (accent teal + caution amber only for stopover)
    const rtSegs = [];
    if (dispatchResult.mode === 'STABILIZE_FIRST' && dispatchResult.stopover) {
      rtSegs.push({
        label: `Quick stop ${bd.stopoverDrive}m`,
        min: bd.stopoverDrive,
        color: '#d97706',
        text: '#fdfbf7',
      });
      rtSegs.push({
        label: `First aid ${bd.stopoverWait}m`,
        min: bd.stopoverWait,
        color: '#b45309',
        text: '#fdfbf7',
      });
      rtSegs.push({
        label: `Transfer ${bd.transferDrive}m`,
        min: bd.transferDrive,
        color: '#0f6e66',
        text: '#fdfbf7',
      });
      rtSegs.push({
        label: `${t.erLabel} ${bd.erHandoff}m`,
        min: bd.erHandoff,
        color: '#158077',
        text: '#fdfbf7',
      });
    } else {
      rtSegs.push({
        label: `${t.directLabel} ${bd.drive}m`,
        min: bd.drive,
        color: '#0f6e66',
        text: '#fdfbf7',
      });
      rtSegs.push({
        label: `${t.erLabel} ${bd.erHandoff}m`,
        min: bd.erHandoff,
        color: '#158077',
        text: '#fdfbf7',
      });
    }

    const renderSegs = (segs) =>
      segs
        .map(
          (s) =>
            `<div class="wf-seg" style="width:${pct(s.min)};background:${s.color};color:${s.text}" title="${s.label}">${
              s.min >= 7 ? `<span>${s.label}</span>` : ''
            }</div>`
        )
        .join('');

    const naiveStatus =
      dispatchResult.naiveTotalMin > 60
        ? `<span class="wf-fail">${dispatchResult.naiveTotalMin}m (${t.missedBy(dispatchResult.naiveTotalMin - 60)})</span>`
        : `<span class="wf-pass">${dispatchResult.naiveTotalMin}m</span>`;

    const rtStatus =
      dispatchResult.totalMin <= 60
        ? `<span class="wf-pass">${dispatchResult.totalMin}m (${t.savedInside(60 - dispatchResult.totalMin)})</span>`
        : `<span class="wf-fail">${dispatchResult.totalMin}m (${t.missedBy(dispatchResult.totalMin - 60)})</span>`;

    const modeChip =
      dispatchResult.mode === 'STABILIZE_FIRST'
        ? `<span class="tag tag-amber">${t.stabilizeLabel}: ${dispatchResult.stopover ? dispatchResult.stopover.shortName : 'CHC'}</span>`
        : `<span class="tag tag-accent">${t.directLabel}: ${dispatchResult.primary ? dispatchResult.primary.shortName : 'L1'}</span>`;

    return `
      <div class="wf-card-inner">
        <div class="wf-head-meta">
          ${modeChip}
          <span class="meta-count mono">0–${maxMin}m</span>
        </div>
        <div class="wf-chart">
          <div class="wf-limit-line" style="left:${limitPct}">
            <span class="wf-limit-label">${t.waterfallLimit}</span>
          </div>
          <div class="wf-row">
            <div class="wf-row-label">${t.waterfallNaive}</div>
            <div class="wf-track">${renderSegs(naiveSegs)}</div>
            <div class="wf-row-total">${naiveStatus}</div>
          </div>
          <div class="wf-row">
            <div class="wf-row-label">${t.waterfallRT}</div>
            <div class="wf-track">${renderSegs(rtSegs)}</div>
            <div class="wf-row-total">${rtStatus}</div>
          </div>
        </div>
        <p class="wf-footnote">${t.waterfallFootnote}</p>
      </div>
    `;
  }

  return {
    I18N,
    PICTOGRAMS,
    getText,
    speakPrompt,
    stopSpeech,
    computeShockIndex,
    renderWaterfallHtml,
  };
});
