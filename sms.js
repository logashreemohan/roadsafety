/* RightTrauma — Two-Way SMS Handshake, Parser, ACK Escalation & Dead-Zone Queue (Loga)
 * Feature #1:
 *   - Outbound RT1 encoder (strictly <=160 chars)
 *   - Inbound HB|... nurse heartbeat parser (supports FULL & PARTIAL tokens)
 *   - Inbound ACK|... parser
 *   - Two-way ACK tracker with 5s demo / 90s real auto-escalation
 *   - Dead-Zone Outbox Queue persisted in localStorage (auto-flushes FIFO on 2G/4G restore)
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
  root.RightTraumaSMS = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const { SMS_CONSTANTS } = C;

  // Encode compact outbound SMS strictly <=160 chars.
  // Example: RT1|L1|20.23,85.81|28m|TO|CT,BLD|#482
  // Mode codes: TO = Trauma-Only (direct), SF = Stabilize-First (CHC stopover)
  function encodeOutboundSMS(dispatchResult) {
    if (!dispatchResult) return '';
    const lvl = dispatchResult.level || 'L2';
    const loc = dispatchResult.crashLoc || C.DEFAULT_CRASH_LOC;
    const latStr = Number(loc.lat).toFixed(2);
    const lonStr = Number(loc.lon).toFixed(2);
    const eta = Number(dispatchResult.totalMin || 0);
    const modeCode = dispatchResult.mode === 'STABILIZE_FIRST' ? 'SF' : 'TO';
    const ref = String(dispatchResult.refId || '000').replace(/^#/, '');

    // Combine required capability tags + EMT/safety modifier tags
    const rawTags = []
      .concat(dispatchResult.requiredCaps || [])
      .concat(dispatchResult.modifierTags || []);
    const uniqueTags = Array.from(new Set(rawTags)).filter(Boolean);

    const build = (tags) =>
      `RT1|${lvl}|${latStr},${lonStr}|${eta}m|${modeCode}|${tags.join(',')}|#${ref}`;

    let sms = build(uniqueTags);
    // Safety truncation if unusually long tag list ever pushes past 160 chars
    let trimmed = uniqueTags.slice();
    while (sms.length > SMS_CONSTANTS.MAX_CHARS && trimmed.length > 0) {
      trimmed.pop();
      sms = build(trimmed);
    }
    if (sms.length > SMS_CONSTANTS.MAX_CHARS) {
      sms = sms.slice(0, SMS_CONSTANTS.MAX_CHARS);
    }
    return sms;
  }

  // Inbound Nurse Heartbeat Parser
  // Accepts FULL:    HB|AIIMS|CT0|NS1|BLD2|ICU1|W35
  // Accepts PARTIAL: HB|AIIMS|CT0|ICU1|W40
  function parseHeartbeatSMS(rawText, hospitals, nowTs) {
    const raw = String(rawText || '').trim();
    if (!raw) {
      return { ok: false, error: 'Empty SMS string. Expected e.g. HB|AIIMS|CT0|ICU1|W40' };
    }

    const parts = raw
      .split('|')
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length < 3 || parts[0].toUpperCase() !== 'HB') {
      return {
        ok: false,
        error: 'Invalid format. Must start with HB|<HOSP_ID>|<TOKENS...> (e.g. HB|AIIMS|CT0|ICU1|W40)',
      };
    }

    const hospitalId = parts[1].toUpperCase();
    const list = Array.isArray(hospitals) ? hospitals : [];
    const target = list.find((h) => String(h.id).toUpperCase() === hospitalId);
    if (!target) {
      const known = list.map((h) => h.id).join(', ');
      return {
        ok: false,
        error: `Unknown hospital ID "${hospitalId}". Known IDs: ${known || 'none'}`,
      };
    }

    const updates = {};
    const changes = [];
    const unknownTokens = [];

    for (let i = 2; i < parts.length; i++) {
      const tok = parts[i].toUpperCase();
      let m;

      if ((m = /^CT([01])$/.exec(tok))) {
        updates.ct = Number(m[1]);
        changes.push(`CT:${target.ct}->${updates.ct}`);
      } else if ((m = /^NS([01])$/.exec(tok))) {
        updates.neuro = Number(m[1]);
        changes.push(`NS:${target.neuro}->${updates.neuro}`);
      } else if ((m = /^BLD([0-9])$/.exec(tok))) {
        updates.blood = Number(m[1]);
        changes.push(`BLD:${target.blood}->${updates.blood}`);
      } else if ((m = /^ICU([0-9]{1,2})$/.exec(tok))) {
        updates.icuBeds = Number(m[1]);
        changes.push(`ICU:${target.icuBeds}->${updates.icuBeds}`);
      } else if ((m = /^PICU([01])$/.exec(tok))) {
        updates.picu = Number(m[1]);
        changes.push(`PICU:${target.picu || 0}->${updates.picu}`);
      } else if ((m = /^OB([01])$/.exec(tok))) {
        updates.obReady = Number(m[1]);
        changes.push(`OB:${target.obReady || 0}->${updates.obReady}`);
      } else if ((m = /^W([0-9]{1,3})$/.exec(tok))) {
        updates.erWaitMin = Number(m[1]);
        changes.push(`WAIT:${target.erWaitMin}m->${updates.erWaitMin}m`);
      } else {
        unknownTokens.push(tok);
      }
    }

    if (unknownTokens.length > 0) {
      return {
        ok: false,
        error: `Unrecognized token(s): ${unknownTokens.join(', ')}. Allowed: CT0/1, NS0/1, BLD0-2, ICU<n>, PICU0/1, OB0/1, W<min>.`,
      };
    }
    if (Object.keys(updates).length === 0) {
      return {
        ok: false,
        error: 'No valid status tokens found after hospital ID.',
      };
    }

    const now = Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now();
    const updatedHospital = Object.assign({}, target, updates, {
      lastHeartbeatTs: new Date(now).toISOString(),
      lastRawSms: raw,
    });

    return {
      ok: true,
      type: 'HB',
      hospitalId: target.id,
      raw,
      updates,
      changes,
      updatedHospital,
      summary: `${target.shortName || target.id} updated via SMS (${changes.join(', ')})`,
    };
  }

  // Inbound Hospital ACK Parser
  // Example: ACK|AIIMS|BAY2|CT-OK|#482
  function parseAckSMS(rawText) {
    const raw = String(rawText || '').trim();
    const parts = raw.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length < 4 || parts[0].toUpperCase() !== 'ACK') {
      return {
        ok: false,
        error: 'Invalid ACK format. Expected ACK|<HOSP_ID>|<BAY>|<STATUS>|#<REF>',
      };
    }
    const hospitalId = parts[1].toUpperCase();
    const bay = parts[2].toUpperCase();
    const status = parts[3].toUpperCase();
    const refId = parts[4] ? parts[4].replace(/^#/, '') : null;
    return {
      ok: true,
      type: 'ACK',
      hospitalId,
      bay,
      status,
      refId,
      raw,
      summary: `ACK from ${hospitalId} (${bay}, ${status}${refId ? ', #' + refId : ''})`,
    };
  }

  // Detect and parse any inbound SMS string (HB| or ACK|)
  function parseInboundSMS(rawText, hospitals, nowTs) {
    const raw = String(rawText || '').trim();
    const prefix = raw.split('|')[0].trim().toUpperCase();
    if (prefix === 'ACK') return parseAckSMS(raw);
    return parseHeartbeatSMS(raw, hospitals, nowTs);
  }

  // Format a simulated hospital ACK reply string for one-click demos
  function formatAckSMS(hospitalId, refId, bay, status) {
    return `ACK|${String(hospitalId).toUpperCase()}|${bay || 'BAY2'}|${status || 'CT-OK'}|#${String(refId).replace(/^#/, '')}`;
  }

  // Simple storage adapter (uses browser localStorage if available, else in-memory map)
  function createMemoryStorage() {
    const store = new Map();
    return {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
  }

  function getDefaultStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        return localStorage;
      }
    } catch (_) {
      // Fallback if storage is disabled
    }
    return createMemoryStorage();
  }

  // Dead-Zone Outbox Queue (persists in localStorage, flushes FIFO on 2G/4G restore)
  class OutboxQueue {
    constructor(storage, storageKey) {
      this.storage = storage || getDefaultStorage();
      this.key = storageKey || SMS_CONSTANTS.OUTBOX_STORAGE_KEY;
    }

    list() {
      try {
        const raw = this.storage.getItem(this.key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    _save(items) {
      this.storage.setItem(this.key, JSON.stringify(items));
    }

    enqueue(msg) {
      const items = this.list();
      const entry = {
        queueId: `Q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        refId: msg.refId,
        hospitalId: msg.hospitalId,
        smsText: String(msg.smsText || '').slice(0, SMS_CONSTANTS.MAX_CHARS),
        queuedAt: msg.queuedAt || new Date().toISOString(),
        status: 'QUEUED_DEAD_ZONE',
      };
      items.push(entry);
      this._save(items);
      return entry;
    }

    flush(sendFn) {
      const items = this.list();
      if (items.length === 0) return [];
      const flushed = [];
      for (const item of items) {
        const sentItem = Object.assign({}, item, {
          status: 'SENT_FLUSHED',
          flushedAt: new Date().toISOString(),
        });
        if (typeof sendFn === 'function') sendFn(sentItem);
        flushed.push(sentItem);
      }
      this._save([]);
      return flushed;
    }

    clear() {
      this._save([]);
    }

    size() {
      return this.list().length;
    }
  }

  // Two-Way ACK Escalation Tracker
  // Status transitions: SENT_UNCONFIRMED -> CONFIRMED | ESCALATED_UNCONFIRMED
  function createAckTracker(dispatchInfo, opts) {
    const options = opts || {};
    const timeoutMs = Number.isFinite(Number(options.timeoutMs))
      ? Number(options.timeoutMs)
      : SMS_CONSTANTS.ACK_DEMO_TIMEOUT_MS;
    const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
    let timerId = null;

    const state = {
      refId: String(dispatchInfo.refId || '').replace(/^#/, ''),
      hospitalId: dispatchInfo.hospitalId,
      hospitalName: dispatchInfo.hospitalName || dispatchInfo.hospitalId,
      backupId: dispatchInfo.backupId || null,
      backupName: dispatchInfo.backupName || null,
      backupPhone: dispatchInfo.backupPhone || null,
      smsText: dispatchInfo.smsText,
      status: 'SENT_UNCONFIRMED',
      sentAt: new Date().toISOString(),
      deadlineMs: Date.now() + timeoutMs,
      timeoutMs,
      ackDetails: null,
      escalatedAt: null,
      backupPinged: false,
    };

    function emit() {
      onStateChange(Object.assign({}, state));
    }

    function start() {
      cancel();
      state.deadlineMs = Date.now() + timeoutMs;
      timerId = setTimeout(() => {
        if (state.status === 'SENT_UNCONFIRMED') {
          state.status = 'ESCALATED_UNCONFIRMED';
          state.escalatedAt = new Date().toISOString();
          state.backupPinged = true;
          emit();
        }
      }, timeoutMs);
      emit();
    }

    function confirm(ackPayload) {
      if (state.status === 'CONFIRMED') return Object.assign({}, state);
      cancel();
      state.status = 'CONFIRMED';
      state.ackDetails = ackPayload || { bay: 'BAY2', status: 'CT-OK', raw: formatAckSMS(state.hospitalId, state.refId) };
      state.confirmedAt = new Date().toISOString();
      emit();
      return Object.assign({}, state);
    }

    function cancel() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    }

    function getState() {
      return Object.assign({}, state);
    }

    return { start, confirm, cancel, getState };
  }

  return {
    encodeOutboundSMS,
    parseHeartbeatSMS,
    parseAckSMS,
    parseInboundSMS,
    formatAckSMS,
    createMemoryStorage,
    OutboxQueue,
    createAckTracker,
  };
});
