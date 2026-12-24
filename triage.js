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
      heroStepTitle: '3 Simple Picture Taps — No App Needed',
      heroStepSub: 'Tap what you see right now. If unsure, we safely assume serious care so no minute is lost.',
      qConscious: '1. Is the person awake?',
      qBreathing: '2. Are they breathing?',
      qBleeding: '3. Heavy bleeding?',
      qHighEnergy: '4. High-speed or bad crash?',
      yes: 'Yes',
      no: 'No',
      notSure: 'Not Sure',
      speakBtn: 'Listen',
      stopSpeak: 'Stop',
      panicIdle: '10-second safety timer — if nobody taps, we choose urgent care to stay safe.',
      panicCounting: (s) => `No tap yet? Choosing urgent care safely in ${s}s…`,
      panicTriggered: 'No tap after 10s — safely treated as serious so doctors get ready.',
      uncertainNote: 'Not sure? That is okay — we safely choose urgent care so no time is lost.',
      emtToggle: 'More Medical Details (for Ambulance Staff)',
      emtHint: 'Optional extra checks for trained helpers. Sent automatically inside the short text alert.',
      emtUnhelmeted: 'Bike crash without helmet',
      emtPediatric: 'Child (under 12 years)',
      emtPregnant: 'Pregnant woman',
      emtSpine: 'Possible neck or back injury',
      emtVitals: 'Hidden Bleeding Check (Heart Rate ÷ Blood Pressure)',
      siNormal: 'Readings look steady right now.',
      siWarn: 'High risk of hidden bleeding — upgraded to urgent hospital!',
      dispatchCta: 'Send Alert to Hospital',
      policyCta: 'Free Treatment & Helper Receipt',
      waterfallTitle: 'Does Going to the Right Hospital Save Time?',
      waterfallSub: 'Same crash, two choices. Turn Rain or Night on and off to see the time change.',
      waterfallNaive: 'Nearest Small Clinic',
      waterfallRT: 'RightTrauma',
      waterfallLimit: '60-MINUTE SAFE LIMIT',
      waterfallFootnote: 'Clinic wait and transfer times are sample estimates.',
      directLabel: 'Straight to Ready Hospital',
      stabilizeLabel: 'Quick Stop to Stabilize First',
      erLabel: 'Care',
      intakeLabel: 'Waiting',
      transferLabel: '2nd Trip',
      reTriageLabel: 'Re-check',
      savedInside: (m) => `${m} min left`,
      missedBy: (m) => `${m} min late`,
      tabTriage: '1. Quick Check',
      tabMap: '2. Map & Texts',
      tabSurge: '3. Big Bus Crash',
      tabGap: '4. Highway Safety Map',
      tabBench: '5. Test Results',
    },
    or: {
      langLabel: 'ଓଡ଼ିଆ',
      heroStepTitle: '୩ଟି ସହଜ ଚିତ୍ର ଟ୍ୟାପ୍ — କୌଣସି ଆପ୍ ଦରକାର ନାହିଁ',
      heroStepSub: 'ଏବେ ଯାହା ଦେଖୁଛନ୍ତି ଟ୍ୟାପ୍ କରନ୍ତୁ । ନିଶ୍ଚିତ ନଥିଲେ ଆମେ ସୁରକ୍ଷିତ ଭାବରେ ଗୁରୁତର ଚିକିତ୍ସା ବାଛୁ ।',
      qConscious: '୧. ରୋଗୀ ଚେତନ ଅଛନ୍ତି କି?',
      qBreathing: '୨. ନିଶ୍ୱାସ ନେଉଛନ୍ତି କି?',
      qBleeding: '୩. ପ୍ରବଳ ରକ୍ତସ୍ରାବ ହେଉଛି କି?',
      qHighEnergy: '୪. ଜୋରରେ ଧକ୍କା / ଭୟଙ୍କର ଦୁର୍ଘଟଣା କି?',
      yes: 'ହଁ',
      no: 'ନା',
      notSure: 'ଜାଣିନାହିଁ',
      speakBtn: 'ଶୁଣନ୍ତୁ',
      stopSpeak: 'ବନ୍ଦ କରନ୍ତୁ',
      panicIdle: '୧୦ ସେକେଣ୍ଡ ସୁରକ୍ଷା ଟାଇମର — ଉତ୍ତର ନ ମିଳିଲେ ସୁରକ୍ଷିତ ଜରୁରୀ ଚିକିତ୍ସା ବାଛିବ ।',
      panicCounting: (s) => `ଉତ୍ତର ନ ମିଳିଲେ ${s} ସେକେଣ୍ଡରେ ସୁରକ୍ଷିତ ଚିକିତ୍ସା ବାଛିବ…`,
      panicTriggered: '୧୦ ସେକେଣ୍ଡ ହେଲା — ସୁରକ୍ଷା ପାଇଁ ଗୁରୁତର ଚିକିତ୍ସା ବାଛାଗଲା ।',
      uncertainNote: '“ଜାଣିନାହିଁ” ଚୟନ — ସୁରକ୍ଷିତ ଭାବେ ଜରୁରୀ ହସ୍ପିଟାଲକୁ ପଠାଯାଉଛି ।',
      emtToggle: 'ଆମ୍ବୁଲାନ୍ସ କର୍ମଚାରୀଙ୍କ ପାଇଁ ଅଧିକ ବିବରଣୀ',
      emtHint: 'ଇଚ୍ଛାଧୀନ ଯାଞ୍ଚ — ଛୋଟ ମେସେଜ୍‌ରେ ହସ୍ପିଟାଲକୁ ପଠାଯାଏ ।',
      emtUnhelmeted: 'ହେଲମେଟ୍ ବିନା ବାଇକ୍ ଦୁର୍ଘଟଣା',
      emtPediatric: 'ଶିଶୁ (୧୨ ବର୍ଷରୁ କମ୍)',
      emtPregnant: 'ଗର୍ଭବତୀ ମହିଳା',
      emtSpine: 'ବେକ ବା ପିଠି ଆଘାତ ସନ୍ଦେହ',
      emtVitals: 'ଭିତର ରକ୍ତସ୍ରାବ ଯାଞ୍ଚ (ହୃଦସ୍ପନ୍ଦନ ÷ ରକ୍ତଚାପ)',
      siNormal: 'ଏବେ ସବୁ ଠିକ୍ ଲାଗୁଛି ।',
      siWarn: 'ଭିତର ରକ୍ତସ୍ରାବ ଭୟ — ଜରୁରୀ ହସ୍ପିଟାଲକୁ ଉନ୍ନୀତ!',
      dispatchCta: 'ହସ୍ପିଟାଲକୁ ସୂଚନା ପଠାନ୍ତୁ',
      policyCta: 'ମାଗଣା ଚିକିତ୍ସା ଓ ସହାୟକ ରସିଦ୍',
      waterfallTitle: 'ସଠିକ୍ ହସ୍ପିଟାଲ ବାଛିଲେ କେତେ ସମୟ ବଞ୍ଚିବ?',
      waterfallSub: 'ଏକଇ ଦୁର୍ଘଟଣା, ଦୁଇଟି ରାସ୍ତା — ବର୍ଷା ଓ ରାତିରେ ପରିବର୍ତ୍ତନ ଦେଖନ୍ତୁ ।',
      waterfallNaive: 'ପାଖ ଛୋଟ କ୍ଲିନିକ୍',
      waterfallRT: 'RightTrauma',
      waterfallLimit: '୬୦ ମିନିଟ୍ ସୁରକ୍ଷିତ ସୀମା',
      waterfallFootnote: 'କ୍ଲିନିକ୍ ଅପେକ୍ଷା ଓ ଯାତ୍ରା ସମୟ ନମୁନା ଅନୁମାନ ଅଟେ ।',
      directLabel: 'ସିଧା ପ୍ରସ୍ତୁତ ହସ୍ପିଟାଲ',
      stabilizeLabel: 'ପ୍ରଥମେ ପ୍ରାଥମିକ ଚିକିତ୍ସା',
      erLabel: 'ଚିକିତ୍ସା',
      intakeLabel: 'ଅପେକ୍ଷା',
      transferLabel: '୨ୟ ଯାତ୍ରା',
      reTriageLabel: 'ପୁନଃ ଯାଞ୍ଚ',
      savedInside: (m) => `${m} ମି. ବାକି`,
      missedBy: (m) => `${m} ମି. ବିଳମ୍ବ`,
      tabTriage: '୧. ସହଜ ଯାଞ୍ଚ',
      tabMap: '୨. ମ୍ୟାପ୍ ଓ ମେସେଜ୍',
      tabSurge: '୩. ବସ୍ ଦୁର୍ଘଟଣା',
      tabGap: '୪. ରାସ୍ତା ସୁରକ୍ଷା ମ୍ୟାପ୍',
      tabBench: '୫. ପରୀକ୍ଷା ଫଳାଫଳ',
    },
  };

  function getText(lang) {
    return I18N[lang] || I18N.en;
  }

  // Bold inline SVG pictograms with traffic-light colors (zero external assets)
  const PICTOGRAMS = {
    conscious: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
      <path d="M22 30c0-7 4.5-12 10-12s10 5 10 12c0 3-1.5 5.5-3.5 7.5V42h-13v-4.5C23.5 35.5 22 33 22 30z" fill="#2563eb"/>
      <rect x="27" y="44" width="10" height="4" rx="2" fill="#1e3a8a"/>
      <circle cx="28" cy="29" r="2" fill="#fff"/>
      <circle cx="36" cy="29" r="2" fill="#fff"/>
    </svg>`,
    breathing: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#dcfce7" stroke="#15803d" stroke-width="3"/>
      <path d="M32 16v14M32 24c-8 0-15 6-15 16 0 4 3 6 7 6 4 0 6-3 6-7V26M32 24c8 0 15 6 15 16 0 4-3 6-7 6-4 0-6-3-6-7V26" fill="#22c55e" stroke="#14532d" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`,
    bleeding: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>
      <path d="M32 15c0 0-14 16-14 25a14 14 0 0 0 28 0c0-9-14-25-14-25z" fill="#dc2626"/>
      <path d="M26 39a6 6 0 0 0 6 6" fill="none" stroke="#fecaca" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
    highEnergy: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
      <polygon points="32,14 37,25 49,21 41,31 51,38 39,40 40,51 32,43 24,51 25,40 13,38 23,31 15,21 27,25" fill="#f59e0b" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/>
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

    // Build Naive segments
    const naiveSegs = [];
    if (nb.wrongDoor) {
      naiveSegs.push({ label: `Drive ${nb.driveToClinicMin}m`, min: nb.driveToClinicMin, color: '#3b82f6' });
      naiveSegs.push({ label: `${t.intakeLabel} ${nb.intakeMin}m`, min: nb.intakeMin, color: '#d97706' });
      naiveSegs.push({ label: `${t.transferLabel} ${nb.secondTransferMin}m`, min: nb.secondTransferMin, color: '#ef4444' });
      naiveSegs.push({ label: `${t.reTriageLabel} ${nb.reTriageMin}m`, min: nb.reTriageMin, color: '#991b1b' });
    } else {
      naiveSegs.push({ label: `Drive ${nb.driveToClinicMin}m`, min: nb.driveToClinicMin, color: '#3b82f6' });
      naiveSegs.push({ label: `${t.erLabel} ${nb.intakeMin}m`, min: nb.intakeMin, color: '#0f766e' });
    }

    // Build RightTrauma segments
    const rtSegs = [];
    if (dispatchResult.mode === 'STABILIZE_FIRST' && dispatchResult.stopover) {
      rtSegs.push({
        label: `Quick stop ${bd.stopoverDrive}m`,
        min: bd.stopoverDrive,
        color: '#f59e0b',
      });
      rtSegs.push({
        label: `First aid ${bd.stopoverWait}m`,
        min: bd.stopoverWait,
        color: '#b45309',
      });
      rtSegs.push({
        label: `To big hosp ${bd.transferDrive}m`,
        min: bd.transferDrive,
        color: '#0d9488',
      });
      rtSegs.push({
        label: `${t.erLabel} ${bd.erHandoff}m`,
        min: bd.erHandoff,
        color: '#115e59',
      });
    } else {
      rtSegs.push({
        label: `${t.directLabel} ${bd.drive}m`,
        min: bd.drive,
        color: '#0284c7',
      });
      rtSegs.push({
        label: `${t.erLabel} ${bd.erHandoff}m`,
        min: bd.erHandoff,
        color: '#0f766e',
      });
    }

    const renderSegs = (segs) =>
      segs
        .map(
          (s) =>
            `<div class="wf-seg" style="width:${pct(s.min)};background:${s.color}" title="${s.label}">${
              s.min >= 7 ? `<span>${s.label}</span>` : ''
            }</div>`
        )
        .join('');

    const naiveStatus =
      dispatchResult.naiveTotalMin > 60
        ? `<span class="wf-fail">${dispatchResult.naiveTotalMin}m ✕ ${t.missedBy(dispatchResult.naiveTotalMin - 60)}</span>`
        : `<span class="wf-pass">${dispatchResult.naiveTotalMin}m ✓</span>`;

    const rtStatus =
      dispatchResult.totalMin <= 60
        ? `<span class="wf-pass">${dispatchResult.totalMin}m ✓ (${t.savedInside(60 - dispatchResult.totalMin)})</span>`
        : `<span class="wf-fail">${dispatchResult.totalMin}m ✕ (${t.missedBy(dispatchResult.totalMin - 60)})</span>`;

    const modeChip =
      dispatchResult.mode === 'STABILIZE_FIRST'
        ? `<span class="badge badge-amber">${t.stabilizeLabel}: ${dispatchResult.stopover ? dispatchResult.stopover.shortName : 'CHC'}</span>`
        : `<span class="badge badge-teal">${t.directLabel}: ${dispatchResult.primary ? dispatchResult.primary.shortName : 'L1'}</span>`;

    return `
      <div class="wf-card-inner">
        <div class="wf-head-meta">
          ${modeChip}
          <span class="small muted">Scale: 0 – ${maxMin} min</span>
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
