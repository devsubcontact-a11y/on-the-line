import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_PATH = path.join(DATA_DIR, 'otl-store.json');

const DEFAULT_STATE = {
  callers: {},         // phoneHash -> caller memory & preferences
  calls: [],           // newest first, capped at 100
  schedules: [],       // outbound scheduled calls (Escape Call & Nana's Daily Ring)
  customPersonas: [],  // user-created interchangeable personas
  personaOverrides: {}, // basePersonaId -> user customizations (voice, gender, accent, instructions, etc.)
  settings: {
    escapeCodeWord: 'exit',
    escapeDelaySeconds: 10,
    caregiverPhone: '',
    caregiverName: 'Family'
  },
  familySummaries: []  // post-call 2-line warm family summaries (newest first, capped at 30)
};

let state = structuredClone(DEFAULT_STATE);

function ensureLoaded() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      state = {
        callers: parsed.callers || {},
        calls: Array.isArray(parsed.calls) ? parsed.calls : [],
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
        customPersonas: Array.isArray(parsed.customPersonas) ? parsed.customPersonas : [],
        personaOverrides: parsed.personaOverrides && typeof parsed.personaOverrides === 'object' ? parsed.personaOverrides : {},
        settings: {
          ...DEFAULT_STATE.settings,
          ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {})
        },
        familySummaries: Array.isArray(parsed.familySummaries) ? parsed.familySummaries : []
      };
    }
  } catch (err) {
    console.warn('[store] Failed to load persisted state, starting fresh:', err.message);
    state = structuredClone(DEFAULT_STATE);
  }
}

function persist() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, DB_PATH);
  } catch (err) {
    console.error('[store] Failed to persist state:', err.message);
  }
}

ensureLoaded();

export function normalizePhone(phone) {
  if (!phone) return '';
  const trimmed = String(phone).trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return `+${digits}`;
}

export function hashPhone(phone) {
  const norm = normalizePhone(phone) || String(phone || 'anonymous');
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 16);
}

export function maskPhone(phone) {
  if (!phone) return 'Private Caller';
  const str = String(phone);
  if (str.startsWith('sim-')) return 'Browser Simulator';
  const digits = str.replace(/\D/g, '');
  if (digits.length < 4) return '•••';
  return `•••-•••-${digits.slice(-4)}`;
}

// --- Callers & Persistent Memory ---

export function getOrCreateCaller(phone, initialName = '') {
  const key = hashPhone(phone);
  if (!state.callers[key]) {
    state.callers[key] = {
      id: key,
      maskedPhone: maskPhone(phone),
      name: initialName || '',
      preferredPersonaId: 'steady',
      memories: [],
      callCount: 0,
      lastCallAt: null,
      smsOptIn: true,
      createdAt: new Date().toISOString()
    };
    persist();
  } else if (initialName && !state.callers[key].name) {
    state.callers[key].name = initialName;
    persist();
  }
  return state.callers[key];
}

export function updateCaller(phone, patch) {
  const caller = getOrCreateCaller(phone);
  Object.assign(caller, patch);
  persist();
  return caller;
}

export function addCallerMemories(phone, newFacts = [], callerName = '') {
  const caller = getOrCreateCaller(phone);
  if (callerName && !caller.name) {
    caller.name = callerName;
  }
  const existingLower = new Set(caller.memories.map((m) => m.text.toLowerCase()));
  for (const fact of newFacts) {
    const clean = String(fact || '').trim();
    if (!clean || clean.length < 4) continue;
    if (!existingLower.has(clean.toLowerCase())) {
      caller.memories.push({
        text: clean,
        savedAt: new Date().toISOString()
      });
      existingLower.add(clean.toLowerCase());
    }
  }
  if (caller.memories.length > 15) {
    caller.memories = caller.memories.slice(-15);
  }
  persist();
  return caller;
}

export function listCallersPublic() {
  return Object.values(state.callers)
    .sort((a, b) => (b.lastCallAt || b.createdAt).localeCompare(a.lastCallAt || a.createdAt))
    .slice(0, 30);
}

export function clearCallerMemory(callerId) {
  if (state.callers[callerId]) {
    state.callers[callerId].memories = [];
    persist();
    return true;
  }
  return false;
}

// --- Calls ---

export function recordCallStart(callMeta) {
  const entry = {
    id: callMeta.callSid || `call-${Date.now()}`,
    callSid: callMeta.callSid || null,
    direction: callMeta.direction || 'inbound',
    personaId: callMeta.personaId || 'steady',
    personaName: callMeta.personaName || 'Maya',
    callerId: callMeta.callerId || null,
    maskedPhone: callMeta.maskedPhone || 'Private Caller',
    recipientName: callMeta.recipientName || '',
    contextNote: callMeta.contextNote || '',
    startedAt: new Date().toISOString(),
    endedAt: null,
    status: 'active',
    interruptions: 0,
    personaSwitches: 0,
    safetyTriggered: false,
    avgLatencyMs: null,
    transcript: []
  };
  state.calls.unshift(entry);
  if (state.calls.length > 100) {
    state.calls = state.calls.slice(0, 100);
  }
  persist();
  return entry;
}

export function updateCallRecord(callId, updater) {
  const call = state.calls.find((c) => c.id === callId || c.callSid === callId);
  if (!call) return null;
  if (typeof updater === 'function') {
    updater(call);
  } else {
    Object.assign(call, updater);
  }
  persist();
  return call;
}

export function listCallsPublic(limit = 25) {
  return state.calls.slice(0, limit);
}

// --- Scheduled Outbound Calls ---

export function createSchedule({
  recipientName,
  phone,
  personaId,
  contextNote,
  scheduledFor,
  recurrence = 'once',
  caregiverPhone = ''
}) {
  const norm = normalizePhone(phone);
  const normCaregiver = caregiverPhone ? normalizePhone(caregiverPhone) : '';
  const item = {
    id: `sched_${crypto.randomBytes(5).toString('hex')}`,
    recipientName: String(recipientName || '').trim(),
    phone: norm,
    maskedPhone: maskPhone(norm),
    caregiverPhone: normCaregiver,
    maskedCaregiverPhone: normCaregiver ? maskPhone(normCaregiver) : '',
    personaId,
    contextNote: String(contextNote || '').trim(),
    scheduledFor,
    recurrence,
    status: 'scheduled',
    callSid: null,
    error: null,
    createdAt: new Date().toISOString()
  };
  state.schedules.unshift(item);
  persist();
  return item;
}

export function getDueSchedules(nowMs = Date.now()) {
  return state.schedules.filter(
    (s) => s.status === 'scheduled' && new Date(s.scheduledFor).getTime() <= nowMs
  );
}

export function updateSchedule(id, patch) {
  const item = state.schedules.find((s) => s.id === id);
  if (!item) return null;
  Object.assign(item, patch);
  persist();
  return item;
}

export function deleteSchedule(id) {
  const before = state.schedules.length;
  state.schedules = state.schedules.filter((s) => s.id !== id);
  if (state.schedules.length !== before) {
    persist();
    return true;
  }
  return false;
}

export function listSchedulesPublic() {
  return state.schedules.map(({ phone, caregiverPhone, ...safe }) => safe);
}

// --- Custom Personas & Base Persona Overrides ---

export function listCustomPersonas() {
  return state.customPersonas;
}

export function addCustomPersona(persona) {
  state.customPersonas.push(persona);
  persist();
  return persona;
}

export function updateCustomPersona(id, patch) {
  const idx = state.customPersonas.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  state.customPersonas[idx] = { ...state.customPersonas[idx], ...patch };
  persist();
  return state.customPersonas[idx];
}

export function removeCustomPersona(id) {
  const before = state.customPersonas.length;
  state.customPersonas = state.customPersonas.filter((p) => p.id !== id);
  if (state.customPersonas.length !== before) {
    persist();
    return true;
  }
  return false;
}

export function getPersonaOverrides() {
  return state.personaOverrides || {};
}

export function setPersonaOverride(baseId, patch) {
  state.personaOverrides[baseId] = {
    ...(state.personaOverrides[baseId] || {}),
    ...patch
  };
  persist();
  return state.personaOverrides[baseId];
}

export function clearPersonaOverride(baseId) {
  if (state.personaOverrides[baseId]) {
    delete state.personaOverrides[baseId];
    persist();
    return true;
  }
  return false;
}

// --- Stealth SMS & Caregiver Settings ---

export function getSettings() {
  return {
    escapeCodeWord: state.settings?.escapeCodeWord || 'exit',
    escapeDelaySeconds: Number(state.settings?.escapeDelaySeconds ?? 10),
    caregiverPhone: state.settings?.caregiverPhone || process.env.CAREGIVER_PHONE_NUMBER || '',
    caregiverName: state.settings?.caregiverName || 'Family'
  };
}

export function getSettingsPublic() {
  const s = getSettings();
  return {
    escapeCodeWord: s.escapeCodeWord,
    escapeDelaySeconds: s.escapeDelaySeconds,
    caregiverName: s.caregiverName,
    hasCaregiverPhone: Boolean(s.caregiverPhone),
    maskedCaregiverPhone: s.caregiverPhone ? maskPhone(s.caregiverPhone) : ''
  };
}

export function updateSettings(patch = {}) {
  const current = getSettings();
  const next = { ...current };
  if (typeof patch.escapeCodeWord === 'string' && patch.escapeCodeWord.trim()) {
    next.escapeCodeWord = patch.escapeCodeWord.trim().toLowerCase().slice(0, 32);
  }
  if (patch.escapeDelaySeconds !== undefined && patch.escapeDelaySeconds !== null && patch.escapeDelaySeconds !== '') {
    const n = Number(patch.escapeDelaySeconds);
    if (!Number.isNaN(n)) {
      next.escapeDelaySeconds = Math.max(0, Math.min(120, Math.round(n)));
    }
  }
  if (typeof patch.caregiverPhone === 'string') {
    next.caregiverPhone = patch.caregiverPhone.trim() ? normalizePhone(patch.caregiverPhone) : '';
  }
  if (typeof patch.caregiverName === 'string' && patch.caregiverName.trim()) {
    next.caregiverName = patch.caregiverName.trim().slice(0, 40);
  }
  state.settings = next;
  persist();
  return getSettingsPublic();
}

// --- Post-Call Family Summaries ---

export function recordFamilySummary(entry) {
  const item = {
    id: `fam_${crypto.randomBytes(4).toString('hex')}`,
    callSid: entry.callSid || null,
    recipientName: entry.recipientName || 'Nana',
    personaName: entry.personaName || 'Arthur',
    durationMinutes: entry.durationMinutes ?? 1,
    summaryText: String(entry.summaryText || '').trim(),
    maskedCaregiverPhone: entry.caregiverPhone ? maskPhone(entry.caregiverPhone) : 'Dashboard Preview',
    smsSent: Boolean(entry.smsSent),
    messageSid: entry.messageSid || null,
    createdAt: new Date().toISOString()
  };
  state.familySummaries.unshift(item);
  if (state.familySummaries.length > 30) {
    state.familySummaries = state.familySummaries.slice(0, 30);
  }
  persist();
  return item;
}

export function listFamilySummaries(limit = 20) {
  return (state.familySummaries || []).slice(0, limit);
}
