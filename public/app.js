const state = {
  health: null,
  personas: [],
  voices: [],
  settings: null,
  familySummaries: [],
  activeMode: 'instant',
  liveCallSid: null,
  livePersonaId: 'steady',
  simWs: null,
  simCallSid: null,
  simVoiceEnabled: false,
  simSpeechBuffer: '',
  filterGender: 'any',
  filterAccent: 'any',
  stats: {
    interrupts: 0,
    switches: 0,
    latencyMs: null,
    safety: 'Active'
  }
};

const els = {
  twilioDot: document.getElementById('twilio-dot'),
  headerPhone: document.getElementById('header-phone'),
  copyPhoneBtn: document.getElementById('copy-phone-btn'),
  metricTwilio: document.getElementById('metric-twilio'),
  metricLlm: document.getElementById('metric-llm'),
  metricActiveCalls: document.getElementById('metric-active-calls'),
  handsetClock: document.getElementById('handset-clock'),
  handsetLineCode: document.getElementById('handset-line-code'),
  handsetName: document.getElementById('handset-name'),
  handsetMeta: document.getElementById('handset-meta'),
  handsetQuote: document.getElementById('handset-quote'),
  heroDtmfPad: document.getElementById('hero-dtmf-pad'),
  directorySearch: document.getElementById('directory-search'),
  personasGrid: document.getElementById('personas-grid'),
  dtmfPad: document.getElementById('dtmf-pad'),
  stealthForm: document.getElementById('stealth-settings-form'),
  stealthCodeInput: document.getElementById('stealth-code-input'),
  stealthDelaySelect: document.getElementById('stealth-delay-select'),
  testStealthBtn: document.getElementById('test-stealth-btn'),
  stealthBanner: document.getElementById('stealth-banner'),
  caregiverForm: document.getElementById('caregiver-form'),
  caregiverPhoneInput: document.getElementById('caregiver-phone-input'),
  caregiverNameInput: document.getElementById('caregiver-name-input'),
  caregiverSavedLabel: document.getElementById('caregiver-saved-label'),
  latestFamilySms: document.getElementById('latest-family-sms'),
  familySummariesList: document.getElementById('family-summaries-list'),
  outPersona: document.getElementById('out-persona'),
  outForm: document.getElementById('outbound-form'),
  outPhone: document.getElementById('out-phone'),
  outName: document.getElementById('out-name'),
  outTime: document.getElementById('out-time'),
  outRecurrence: document.getElementById('out-recurrence'),
  outCaregiver: document.getElementById('out-caregiver'),
  outContext: document.getElementById('out-context'),
  outSubmitBtn: document.getElementById('outbound-submit-btn'),
  outBanner: document.getElementById('outbound-banner'),
  recipientRow: document.getElementById('recipient-row'),
  schedTimeWrap: document.getElementById('schedule-time-wrap'),
  schedRecurWrap: document.getElementById('schedule-recur-wrap'),
  schedulesList: document.getElementById('schedules-list'),
  callersList: document.getElementById('callers-list'),
  recentCallsList: document.getElementById('recent-calls-list'),
  transcriptFeed: document.getElementById('transcript-feed'),
  consoleLiveDot: document.getElementById('console-live-dot'),
  consoleStatusTitle: document.getElementById('console-status-title'),
  consoleCallMeta: document.getElementById('console-call-meta'),
  statLatency: document.getElementById('stat-latency'),
  statInterrupts: document.getElementById('stat-interrupts'),
  statSwitches: document.getElementById('stat-switches'),
  statSafety: document.getElementById('stat-safety'),
  simToggleBtn: document.getElementById('sim-toggle-btn'),
  simVoiceToggleBtn: document.getElementById('sim-voice-toggle-btn'),
  simForm: document.getElementById('sim-form'),
  simInput: document.getElementById('sim-input'),
  simMicBtn: document.getElementById('sim-mic-btn'),
  simInterruptBtn: document.getElementById('sim-interrupt-btn'),
  simSendBtn: document.getElementById('sim-send-btn'),
  focusModal: document.getElementById('focus-modal'),
  closeFocusModalBtn: document.getElementById('close-focus-modal-btn'),
  focusTaskInput: document.getElementById('focus-task-input'),
  focusDurGroup: document.getElementById('focus-dur-group'),
  focusStateLabel: document.getElementById('focus-state-label'),
  focusTimeDisplay: document.getElementById('focus-time-display'),
  focusStartBtn: document.getElementById('focus-start-btn'),
  focusResetBtn: document.getElementById('focus-reset-btn'),
  customModal: document.getElementById('custom-modal'),
  customModalTitle: document.getElementById('custom-modal-title'),
  heroCreateBtn: document.getElementById('hero-create-btn'),
  openCustomModalBtn: document.getElementById('open-custom-modal-btn'),
  closeCustomModalBtn: document.getElementById('close-custom-modal-btn'),
  cpCancelBtn: document.getElementById('cp-cancel-btn'),
  customPersonaForm: document.getElementById('custom-persona-form'),
  cpEditId: document.getElementById('cp-edit-id'),
  cpName: document.getElementById('cp-name'),
  cpRole: document.getElementById('cp-role'),
  cpGenderPills: document.getElementById('cp-gender-pills'),
  cpAccent: document.getElementById('cp-accent'),
  cpVoice: document.getElementById('cp-voice'),
  cpExpressiveness: document.getElementById('cp-expressiveness'),
  cpPace: document.getElementById('cp-pace'),
  cpInstructions: document.getElementById('cp-instructions'),
  cpGreeting: document.getElementById('cp-greeting'),
  cpSaveBtn: document.getElementById('cp-save-btn'),
  cpResetBtn: document.getElementById('cp-reset-btn'),
  toast: document.getElementById('toast')
};

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripAudioTags(text = '') {
  return String(text).replace(/\[[^\]]+\]\s*/g, '').trim();
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), 2800);
}

function showBanner(el, msg, isError = false) {
  el.textContent = msg;
  el.className = `status-banner show ${isError ? 'err' : 'ok'}`;
}

function updateClock() {
  if (!els.handsetClock) return;
  els.handsetClock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
updateClock();
setInterval(updateClock, 15000);

function getPersona(id) {
  return state.personas.find((p) => p.id === id) || state.personas[0] || null;
}

function updateHandsetDisplay(persona) {
  if (!persona) return;
  const lineNum = persona.dtmf ? String(persona.dtmf).padStart(2, '0') : '••';
  els.handsetLineCode.textContent = `LINE ${lineNum} · ${state.liveCallSid || state.simCallSid ? 'ON CALL' : 'READY'}`;
  els.handsetName.textContent = `${persona.name} — ${persona.role}`;
  els.handsetMeta.textContent = `${persona.accent || 'Natural'} · ${persona.pace || 'balanced'} · ElevenLabs v4`;
  els.handsetQuote.textContent = `"${stripAudioTags(persona.welcomeGreeting || persona.tagline || '')}"`;
}

function updateStatsUI() {
  els.statLatency.textContent = state.stats.latencyMs != null ? `${state.stats.latencyMs} ms` : '—';
  els.statInterrupts.textContent = String(state.stats.interrupts);
  els.statSwitches.textContent = String(state.stats.switches);
  els.statSafety.textContent = state.stats.safety;
}

function appendMessage({ role, label, text, extraClass = '' }) {
  const empty = els.transcriptFeed.querySelector('.transcript-empty');
  if (empty) empty.remove();

  const row = document.createElement('div');
  row.className = `msg-row ${role} ${extraClass}`.trim();

  if (label) {
    const lbl = document.createElement('span');
    lbl.className = 'msg-label';
    lbl.textContent = label;
    row.appendChild(lbl);
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = stripAudioTags(text);
  row.appendChild(bubble);

  els.transcriptFeed.appendChild(row);
  els.transcriptFeed.scrollTop = els.transcriptFeed.scrollHeight;
  return bubble;
}

function speakIfEnabled(text) {
  if (!state.simVoiceEnabled || !('speechSynthesis' in window)) return;
  const clean = stripAudioTags(text);
  if (!clean) return;
  try {
    const u = new SpeechSynthesisUtterance(clean);
    u.rate = 0.98;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore browser TTS errors
  }
}

// ==========================================================
// Data Loaders
// ==========================================================

async function loadHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    state.health = data;

    if (data.twilioConfigured && data.twilioPhoneNumber) {
      els.twilioDot.classList.add('online');
      els.headerPhone.textContent = data.twilioPhoneNumber;
      els.metricTwilio.textContent = 'Connected';
    } else {
      els.twilioDot.classList.remove('online');
      els.headerPhone.textContent = 'Simulator Ready';
      els.metricTwilio.textContent = 'Pending Twilio Key';
    }

    els.metricLlm.textContent = data.llm?.configured
      ? `${data.llm.provider} (${data.llm.model})`
      : 'Local Demo Engine';
    els.metricActiveCalls.textContent = String(data.activeCallCount || 0);
  } catch (err) {
    console.error('Health check failed:', err);
  }
}

async function loadPersonas() {
  const res = await fetch('/api/personas');
  const data = await res.json();
  state.personas = data.personas || [];
  state.voices = data.voices || [];

  renderPersonas();
  renderDtmfPads();
  renderOutboundSelect();
  updateHandsetDisplay(getPersona(state.livePersonaId));
}

async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    const { settings } = await res.json();
    state.settings = settings;
    if (settings) {
      els.stealthCodeInput.value = settings.escapeCodeWord || 'exit';
      els.stealthDelaySelect.value = String(settings.escapeDelaySeconds ?? 10);
      els.caregiverNameInput.value = settings.caregiverName || 'Family';
      els.caregiverSavedLabel.textContent = settings.hasCaregiverPhone
        ? `Saved: ${settings.maskedCaregiverPhone}`
        : 'Not set yet (dashboard preview active)';
    }
  } catch (err) {
    console.warn('Settings load skipped:', err);
  }
}

async function loadFamilySummaries() {
  try {
    const res = await fetch('/api/family-summaries');
    const { summaries } = await res.json();
    state.familySummaries = summaries || [];
    renderFamilySummaries();
  } catch (err) {
    console.warn('Family summaries load skipped:', err);
  }
}

async function loadSchedules() {
  const res = await fetch('/api/schedules');
  const { schedules } = await res.json();
  if (!schedules?.length) {
    els.schedulesList.innerHTML = '<p class="empty-note">No scheduled calls yet.</p>';
    return;
  }
  els.schedulesList.innerHTML = schedules
    .slice(0, 12)
    .map((s) => {
      const p = getPersona(s.personaId);
      const when = new Date(s.scheduledFor).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      return `
        <div class="list-row">
          <div>
            <div class="list-row-title">${esc(s.recipientName || s.maskedPhone)} · ${esc(p ? p.name : s.personaId)}</div>
            <div class="list-row-meta">${esc(s.status.toUpperCase())} · ${esc(s.recurrence)} · ${esc(when)}${s.maskedCaregiverPhone ? ` · Family SMS: ${esc(s.maskedCaregiverPhone)}` : ''}</div>
          </div>
          <button class="btn btn-outline btn-sm del-sched-btn" data-id="${esc(s.id)}" type="button">Cancel</button>
        </div>
      `;
    })
    .join('');

  els.schedulesList.querySelectorAll('.del-sched-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/schedules/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
      loadSchedules();
      showToast('Scheduled call cancelled');
    });
  });
}

async function loadCallers() {
  const res = await fetch('/api/callers');
  const { callers } = await res.json();
  if (!callers?.length) {
    els.callersList.innerHTML = '<p class="empty-note">No caller memories recorded yet.</p>';
    return;
  }
  els.callersList.innerHTML = callers
    .map((c) => {
      const pref = getPersona(c.preferredPersonaId);
      const prefLabel = pref ? pref.name : c.preferredPersonaId;
      const tags = (c.memories || [])
        .map((m) => `<span class="memory-tag">${esc(m.text)}</span>`)
        .join('');
      return `
        <div class="list-row" style="align-items: flex-start;">
          <div>
            <div class="list-row-title">${esc(c.name || c.maskedPhone)} <span class="dir-voice">· ${c.callCount || 0} calls · Prefers ${esc(prefLabel)}</span></div>
            <div class="memory-tags">${tags || '<span class="empty-note">No saved facts yet.</span>'}</div>
          </div>
          <button class="btn btn-outline btn-sm clear-mem-btn" data-id="${esc(c.id)}" type="button">Clear</button>
        </div>
      `;
    })
    .join('');

  els.callersList.querySelectorAll('.clear-mem-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/callers/${encodeURIComponent(btn.dataset.id)}/memories`, { method: 'DELETE' });
      loadCallers();
      showToast('Caller memories cleared');
    });
  });
}

async function loadRecentCalls() {
  const res = await fetch('/api/calls');
  const { recent, active } = await res.json();
  els.metricActiveCalls.textContent = String((active || []).length);

  if (!recent?.length) {
    els.recentCallsList.innerHTML = '<p class="empty-note">No calls logged yet.</p>';
    return;
  }
  els.recentCallsList.innerHTML = recent
    .slice(0, 10)
    .map((c) => {
      const when = new Date(c.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `
        <div class="list-row">
          <div>
            <div class="list-row-title">${esc(c.personaName)} · ${esc(c.recipientName || c.maskedPhone)}</div>
            <div class="list-row-meta">${esc(c.direction)} · ${esc(c.status)} · ${esc(when)} · Latency: ${c.avgLatencyMs ? `${c.avgLatencyMs}ms` : '—'} · Switches: ${c.personaSwitches || 0}</div>
          </div>
        </div>
      `;
    })
    .join('');
}

// ==========================================================
// Renderers
// ==========================================================

function renderPersonas() {
  const q = (els.directorySearch?.value || '').toLowerCase().trim();
  const filtered = state.personas.filter((p) => {
    if (!q) return true;
    const hay = `${p.dtmf || ''} 0${p.dtmf || ''} ${p.name} ${p.role} ${p.tagline} ${p.bestFor || ''} ${p.accent || ''} ${p.id === 'bodydouble' ? 'adhd focus laundry study' : ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (!filtered.length) {
    els.personasGrid.innerHTML = '<p class="empty-note" style="padding: 16px 0;">No directory listings match that search.</p>';
    return;
  }

  const hasActiveCall = Boolean(state.liveCallSid || (state.simWs && state.simWs.readyState === WebSocket.OPEN));

  els.personasGrid.innerHTML = filtered
    .map((p) => {
      const lineNum = p.dtmf ? String(p.dtmf).padStart(2, '0') : 'CU';
      const isSelected = p.id === state.livePersonaId;
      const isOnTheLine = isSelected && hasActiveCall;
      return `
        <article class="directory-row ${isSelected ? 'is-active' : ''}">
          <div class="directory-left">
            <div class="line-badge">${esc(lineNum)}</div>
            <div>
              <div class="dir-title-row">
                <h3 class="dir-name">${esc(p.name)}</h3>
                <span class="dir-role">${esc(p.role)}</span>
                <span class="dir-voice">· ${esc(p.accent || 'Natural')} · ${p.gender === 'male' ? 'Male' : 'Female'}${p.isCustomized ? ' · Customized' : ''}</span>
              </div>
              <p class="dir-desc">${esc(p.tagline || p.bestFor || '')}</p>
            </div>
          </div>

          <div class="directory-actions">
            <button type="button" class="btn ${isOnTheLine ? 'btn-accent' : 'btn-primary'} btn-sm dial-persona-btn" data-id="${esc(p.id)}">
              ${isOnTheLine ? 'On The Line' : `Dial ${esc(lineNum)}`}
            </button>
            <button type="button" class="btn btn-outline btn-sm customize-persona-btn" data-id="${esc(p.id)}">
              Customize
            </button>
            ${p.id === 'bodydouble' ? '<button type="button" class="btn btn-outline btn-sm open-focus-btn">Focus Timer</button>' : ''}
            ${p.isCustom ? `<button type="button" class="btn btn-danger-outline btn-sm delete-persona-btn" data-id="${esc(p.id)}">Delete</button>` : ''}
          </div>
        </article>
      `;
    })
    .join('');

  els.personasGrid.querySelectorAll('.dial-persona-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlePersonaSelect(btn.dataset.id));
  });

  els.personasGrid.querySelectorAll('.customize-persona-btn').forEach((btn) => {
    btn.addEventListener('click', () => openCustomizerModal(btn.dataset.id));
  });

  els.personasGrid.querySelectorAll('.open-focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => els.focusModal.classList.add('open'));
  });

  els.personasGrid.querySelectorAll('.delete-persona-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/personas/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
      await loadPersonas();
      showToast('Custom listing removed');
    });
  });
}

function renderDtmfPads() {
  const keys = state.personas.filter((p) => p.dtmf).slice(0, 5);
  const markup = keys
    .map(
      (p) => `
      <button type="button" class="dtmf-btn ${p.id === state.livePersonaId ? 'active' : ''}" data-id="${esc(p.id)}" data-dtmf="${esc(p.dtmf)}">
        <span class="dtmf-num">${esc(p.dtmf)}</span>
        <span class="dtmf-name">${esc(p.name)}</span>
      </button>
    `
    )
    .join('');

  els.heroDtmfPad.innerHTML = markup;
  els.dtmfPad.innerHTML = markup;

  [els.heroDtmfPad, els.dtmfPad].forEach((container) => {
    container.querySelectorAll('.dtmf-btn').forEach((btn) => {
      btn.addEventListener('click', () => handlePersonaSelect(btn.dataset.id, btn.dataset.dtmf));
    });
  });
}

function renderOutboundSelect() {
  const prev = els.outPersona.value;
  els.outPersona.innerHTML = state.personas
    .map((p) => `<option value="${esc(p.id)}">${p.dtmf ? `0${esc(p.dtmf)} · ` : ''}${esc(p.name)} — ${esc(p.role)}</option>`)
    .join('');
  if (prev && state.personas.some((p) => p.id === prev)) {
    els.outPersona.value = prev;
  }
}

function renderFamilySummaries() {
  if (!state.familySummaries.length) {
    els.familySummariesList.innerHTML = '';
    return;
  }
  const latest = state.familySummaries[0];
  els.latestFamilySms.textContent = `"${latest.summaryText}"`;
  els.familySummariesList.innerHTML = state.familySummaries
    .slice(0, 4)
    .map((s) => {
      const when = new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `
        <div class="summary-item">
          <div class="summary-meta">${esc(s.recipientName)} with ${esc(s.personaName)} · ${esc(when)} · ${s.smsSent ? `SMS sent to ${esc(s.maskedCaregiverPhone)}` : 'Dashboard Preview'}</div>
          <div>${esc(s.summaryText)}</div>
        </div>
      `;
    })
    .join('');
}

// ==========================================================
// Persona Selection & Live Mid-Call Switching
// ==========================================================

async function handlePersonaSelect(personaId, dtmfDigit = null) {
  const p = getPersona(personaId);
  if (!p) return;
  state.livePersonaId = p.id;
  updateHandsetDisplay(p);
  renderPersonas();
  renderDtmfPads();

  if (state.simWs && state.simWs.readyState === WebSocket.OPEN && dtmfDigit) {
    els.consoleStatusTitle.textContent = `Browser Preview · ${p.name} (${p.role})`;
    state.simWs.send(JSON.stringify({ type: 'dtmf', digit: String(dtmfDigit) }));
    showToast(`Switched live simulator to ${p.name}`);
    return;
  }

  const activeSid = state.liveCallSid || state.simCallSid;
  if (activeSid) {
    if (state.simWs && state.simWs.readyState === WebSocket.OPEN) {
      els.consoleStatusTitle.textContent = `Browser Preview · ${p.name} (${p.role})`;
    } else if (state.liveCallSid) {
      els.consoleStatusTitle.textContent = `LIVE PHONE CALL · ${p.name} (${p.role})`;
    }
    await fetch(`/api/calls/${encodeURIComponent(activeSid)}/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personaId: p.id })
    });
    showToast(`Switched active call to ${p.name}`);
  } else {
    showToast(`Selected ${p.name} (${p.role})`);
  }
}

// ==========================================================
// Stealth SMS & Caregiver Settings
// ==========================================================

els.stealthForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const escapeCodeWord = els.stealthCodeInput.value.trim().toLowerCase() || 'exit';
  const escapeDelaySeconds = Number(els.stealthDelaySelect.value || 10);
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ escapeCodeWord, escapeDelaySeconds })
  });
  if (res.ok) {
    await loadSettings();
    showBanner(
      els.stealthBanner,
      `Saved! Text "${escapeCodeWord.toUpperCase()}" to the hotline for a silent ${escapeDelaySeconds}s Escape Call.`
    );
  }
});

els.testStealthBtn.addEventListener('click', async () => {
  const codeWord = (els.stealthCodeInput.value.trim() || 'exit').toLowerCase();
  const delaySeconds = Number(els.stealthDelaySelect.value || 10);
  const to = els.outPhone.value.trim() || '+15550199999';

  const res = await fetch('/api/stealth/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, codeWord, delaySeconds })
  });

  if (res.ok) {
    showBanner(
      els.stealthBanner,
      `Stealth SMS "${codeWord.toUpperCase()}" received → Empty <Response/> returned (zero phone buzz!) → Escape Call scheduled in ${delaySeconds}s.`
    );
    loadSchedules();
    showToast('Stealth Escape Call armed');
  } else {
    showBanner(els.stealthBanner, 'Could not trigger stealth test.', true);
  }
});

els.caregiverForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const caregiverPhone = els.caregiverPhoneInput.value.trim();
  const caregiverName = els.caregiverNameInput.value.trim() || 'Family';
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caregiverPhone, caregiverName })
  });
  if (res.ok) {
    await loadSettings();
    els.caregiverPhoneInput.value = '';
    showToast('Caregiver SMS settings saved');
  }
});

// ==========================================================
// Outbound Call & Schedule Studio
// ==========================================================

function setStudioMode(mode) {
  state.activeMode = mode;
  document.querySelectorAll('.mode-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.mode === mode);
  });

  els.recipientRow?.classList.toggle('single-col', mode !== 'schedule');
  els.schedTimeWrap.style.display = mode === 'schedule' ? 'grid' : 'none';
  els.schedRecurWrap.style.display = mode === 'schedule' ? 'grid' : 'none';

  if (mode === 'escape') {
    els.outPersona.value = 'escape';
    els.outSubmitBtn.textContent = 'Arm 10-Second Escape Call';
  } else if (mode === 'schedule') {
    els.outPersona.value = 'nana';
    els.outSubmitBtn.textContent = 'Schedule Daily Ring';
    if (!els.outTime.value) {
      const soon = new Date(Date.now() + 5 * 60 * 1000);
      soon.setMinutes(soon.getMinutes() - soon.getTimezoneOffset());
      els.outTime.value = soon.toISOString().slice(0, 16);
    }
  } else {
    els.outSubmitBtn.textContent = 'Place Outbound Call Now';
  }
}

document.querySelectorAll('.mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => setStudioMode(tab.dataset.mode));
});

els.outForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    to: els.outPhone.value.trim(),
    personaId: els.outPersona.value,
    recipientName: els.outName.value.trim(),
    contextNote: els.outContext.value.trim(),
    caregiverPhone: els.outCaregiver?.value.trim() || ''
  };

  try {
    let res;
    if (state.activeMode === 'schedule') {
      payload.scheduledFor = els.outTime.value ? new Date(els.outTime.value).toISOString() : undefined;
      payload.recurrence = els.outRecurrence.value;
      res = await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } else {
      if (state.activeMode === 'escape') payload.delaySeconds = 10;
      res = await fetch('/api/calls/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }

    const data = await res.json();
    if (!res.ok) {
      showBanner(els.outBanner, data.error || 'Call request failed.', true);
      return;
    }

    if (data.scheduled || data.schedule) {
      showBanner(els.outBanner, 'Call scheduled! Check the Upcoming Calls queue.');
      loadSchedules();
    } else {
      showBanner(els.outBanner, `Calling now with ${data.personaName}! (SID: ${data.callSid})`);
    }
  } catch (err) {
    showBanner(els.outBanner, err.message, true);
  }
});

// ==========================================================
// Browser WebSocket Call Simulator (Real /ws/relay Engine)
// ==========================================================

let activeAssistantBubble = null;

function setSimControls(active) {
  els.simInput.disabled = !active;
  els.simMicBtn.disabled = !active;
  els.simInterruptBtn.disabled = !active;
  els.simSendBtn.disabled = !active;
  els.simToggleBtn.textContent = active ? 'End Browser Preview' : 'Start Browser Text Preview';
  els.consoleLiveDot.classList.toggle('active', active);
}

function startSimulator() {
  if (state.simWs) {
    state.simWs.close();
    return;
  }

  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${window.location.host}/ws/relay`);
  const simSid = `sim_${Date.now()}`;
  const persona = getPersona(state.livePersonaId);

  state.simWs = ws;
  state.simCallSid = simSid;
  state.stats = { interrupts: 0, switches: 0, latencyMs: null, safety: 'Active' };
  updateStatsUI();

  els.transcriptFeed.innerHTML = '';

  ws.addEventListener('open', () => {
    setSimControls(true);
    els.consoleStatusTitle.textContent = `Browser Preview · ${persona.name} (${persona.role})`;
    els.consoleCallMeta.textContent = `WebSocket /ws/relay live · Press 1–5 to switch voice`;
    updateHandsetDisplay(persona);
    renderPersonas();

    ws.send(
      JSON.stringify({
        type: 'setup',
        sessionId: `VX_${simSid}`,
        callSid: simSid,
        from: 'sim-browser-caller',
        to: '+15550001111',
        direction: 'inbound',
        customParameters: {
          personaId: persona.id,
          direction: 'inbound',
          welcomeGreeting: persona.welcomeGreeting
        }
      })
    );

    appendMessage({ role: 'assistant', label: persona.name, text: persona.welcomeGreeting });
    speakIfEnabled(persona.welcomeGreeting);
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }

    if (msg.type === 'text') {
      const p = getPersona(state.livePersonaId);
      if (!activeAssistantBubble && msg.token) {
        activeAssistantBubble = appendMessage({
          role: 'assistant',
          label: p?.name || 'OTL',
          text: ''
        });
        state.simSpeechBuffer = '';
      }
      if (msg.token && activeAssistantBubble) {
        state.simSpeechBuffer += msg.token;
        activeAssistantBubble.textContent = stripAudioTags(state.simSpeechBuffer);
        els.transcriptFeed.scrollTop = els.transcriptFeed.scrollHeight;
      }
      if (msg.last) {
        speakIfEnabled(state.simSpeechBuffer);
        activeAssistantBubble = null;
        state.simSpeechBuffer = '';
      }
    } else if (msg.type === 'config') {
      appendMessage({
        role: 'system',
        text: `Twilio ConversationRelay config updated → ${msg.language?.voice} (${msg.language?.code})`
      });
    }
  });

  ws.addEventListener('close', () => {
    state.simWs = null;
    state.simCallSid = null;
    activeAssistantBubble = null;
    setSimControls(false);
    els.consoleStatusTitle.textContent = 'Preview ended · Ready for next call';
    els.consoleCallMeta.textContent = 'Real calls use ElevenLabs v4 human voices · Ready';
    updateHandsetDisplay(getPersona(state.livePersonaId));
    renderPersonas();
    setTimeout(() => {
      loadCallers();
      loadRecentCalls();
      loadFamilySummaries();
    }, 350);
  });
}

els.simToggleBtn.addEventListener('click', startSimulator);

els.simVoiceToggleBtn.addEventListener('click', () => {
  state.simVoiceEnabled = !state.simVoiceEnabled;
  els.simVoiceToggleBtn.setAttribute('aria-pressed', String(state.simVoiceEnabled));
  els.simVoiceToggleBtn.textContent = state.simVoiceEnabled
    ? 'Laptop Draft Speech: On'
    : 'Laptop Draft Speech: Off';
  if (!state.simVoiceEnabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
});

function sendSimPrompt(text) {
  if (!text) return;
  if (!state.simWs || state.simWs.readyState !== WebSocket.OPEN) {
    startSimulator();
    setTimeout(() => sendSimPrompt(text), 450);
    return;
  }
  activeAssistantBubble = null;
  appendMessage({ role: 'user', label: 'You', text });
  state.simWs.send(
    JSON.stringify({
      type: 'prompt',
      voicePrompt: text,
      lang: 'en-US',
      last: true
    })
  );
}

els.simForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = els.simInput.value.trim();
  if (!val) return;
  els.simInput.value = '';
  sendSimPrompt(val);
});

els.simInterruptBtn.addEventListener('click', () => {
  if (!state.simWs || state.simWs.readyState !== WebSocket.OPEN) return;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  state.simWs.send(
    JSON.stringify({
      type: 'interrupt',
      utteranceUntilInterrupt: state.simSpeechBuffer.slice(0, 60),
      durationUntilInterruptMs: 300
    })
  );
  activeAssistantBubble = null;
  appendMessage({ role: 'system', text: 'Caller interrupted (barge-in) — generation aborted immediately' });
});

document.querySelectorAll('.quick-prompt-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const pid = btn.dataset.persona;
    if (pid && pid !== state.livePersonaId) {
      const p = getPersona(pid);
      await handlePersonaSelect(pid, p?.dtmf);
    }
    sendSimPrompt(btn.dataset.prompt);
  });
});

// Optional browser microphone input
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recog = new SpeechRecognition();
  recog.lang = 'en-US';
  recog.interimResults = false;
  recog.onresult = (ev) => {
    const spoken = ev.results?.[0]?.[0]?.transcript;
    if (spoken) sendSimPrompt(spoken);
  };
  els.simMicBtn.addEventListener('click', () => {
    try {
      recog.start();
      showToast('Listening…');
    } catch {
      // ignore
    }
  });
}

// ==========================================================
// Body Double Focus Timer Modal
// ==========================================================

let focusMinutes = 10;
let focusRemaining = 600;
let focusTimer = null;

function renderFocusClock() {
  const m = String(Math.floor(focusRemaining / 60)).padStart(2, '0');
  const s = String(focusRemaining % 60).padStart(2, '0');
  els.focusTimeDisplay.textContent = `${m}:${s}`;
}

els.focusDurGroup.querySelectorAll('.choice-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    clearInterval(focusTimer);
    focusTimer = null;
    focusMinutes = Number(btn.dataset.min);
    focusRemaining = focusMinutes * 60;
    renderFocusClock();
    els.focusStartBtn.textContent = 'Start Quiet Session';
    els.focusStateLabel.textContent = 'READY · RILEY ON THE LINE';
    els.focusDurGroup.querySelectorAll('.choice-pill').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

els.focusStartBtn.addEventListener('click', () => {
  if (focusTimer) {
    clearInterval(focusTimer);
    focusTimer = null;
    els.focusStartBtn.textContent = 'Resume Session';
    els.focusStateLabel.textContent = 'PAUSED · NO RUSH';
    return;
  }
  const task = els.focusTaskInput.value.trim();
  els.focusStateLabel.textContent = task ? `IN SESSION · ${task.slice(0, 26).toUpperCase()}` : 'IN SESSION · QUIET COMPANY';
  els.focusStartBtn.textContent = 'Pause';
  focusTimer = setInterval(() => {
    focusRemaining = Math.max(0, focusRemaining - 1);
    renderFocusClock();
    if (focusRemaining === 0) {
      clearInterval(focusTimer);
      focusTimer = null;
      els.focusStateLabel.textContent = 'SESSION COMPLETE';
      els.focusStartBtn.textContent = 'Start Another Round';
      showToast('Focus session complete — nice work!');
    }
  }, 1000);
});

els.focusResetBtn.addEventListener('click', () => {
  clearInterval(focusTimer);
  focusTimer = null;
  focusRemaining = focusMinutes * 60;
  renderFocusClock();
  els.focusStartBtn.textContent = 'Start Quiet Session';
  els.focusStateLabel.textContent = 'READY · RILEY ON THE LINE';
});

els.closeFocusModalBtn.addEventListener('click', () => els.focusModal.classList.remove('open'));
els.focusModal.addEventListener('click', (e) => {
  if (e.target === els.focusModal) els.focusModal.classList.remove('open');
});

// ==========================================================
// 3-Step Voice Customizer Modal
// ==========================================================

function populateVoiceSelect(selectedBaseId = '') {
  const filtered = state.voices.filter((v) => {
    const gOk = state.filterGender === 'any' || v.gender === state.filterGender;
    const aOk = state.filterAccent === 'any' || v.accent === state.filterAccent;
    return gOk && aOk;
  });
  const list = filtered.length ? filtered : state.voices;
  els.cpVoice.innerHTML = list
    .map((v) => `<option value="${esc(v.baseId)}">${esc(v.label)}</option>`)
    .join('');

  if (selectedBaseId && list.some((v) => v.baseId === selectedBaseId)) {
    els.cpVoice.value = selectedBaseId;
  }
}

function openCustomizerModal(personaId = null) {
  const p = personaId ? getPersona(personaId) : null;
  els.cpEditId.value = p ? p.id : '';
  els.customModalTitle.textContent = p ? `Customize ${p.name}` : 'Add New Directory Listing';
  els.cpName.value = p ? p.name : '';
  els.cpRole.value = p ? p.role : '';
  els.cpExpressiveness.value = p ? p.expressiveness || 'expressive' : 'expressive';
  els.cpPace.value = p ? p.pace || 'balanced' : 'balanced';
  els.cpInstructions.value = p ? p.customInstructions || '' : '';
  els.cpGreeting.value = p ? p.welcomeGreeting || '' : '';
  els.cpResetBtn.style.display = p && !p.isCustom && p.isCustomized ? 'inline-flex' : 'none';

  state.filterGender = 'any';
  state.filterAccent = 'any';
  els.cpAccent.value = 'any';
  els.cpGenderPills.querySelectorAll('.choice-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.gender === 'any');
  });

  populateVoiceSelect(p?.voiceBaseId || '');
  els.customModal.classList.add('open');
}

function closeCustomizerModal() {
  els.customModal.classList.remove('open');
}

els.openCustomModalBtn.addEventListener('click', () => openCustomizerModal(null));
els.heroCreateBtn.addEventListener('click', () => openCustomizerModal(null));
els.closeCustomModalBtn.addEventListener('click', closeCustomizerModal);
els.cpCancelBtn.addEventListener('click', closeCustomizerModal);
els.customModal.addEventListener('click', (e) => {
  if (e.target === els.customModal) closeCustomizerModal();
});

els.cpGenderPills.querySelectorAll('.choice-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.filterGender = btn.dataset.gender;
    els.cpGenderPills.querySelectorAll('.choice-pill').forEach((b) => b.classList.toggle('active', b === btn));
    populateVoiceSelect(els.cpVoice.value);
  });
});

els.cpAccent.addEventListener('change', () => {
  state.filterAccent = els.cpAccent.value;
  populateVoiceSelect(els.cpVoice.value);
});

document.querySelectorAll('.idea-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const cur = els.cpInstructions.value.trim();
    els.cpInstructions.value = cur ? `${cur} ${chip.dataset.chip}` : chip.dataset.chip;
  });
});

els.customPersonaForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = els.cpEditId.value.trim();
  const payload = {
    name: els.cpName.value.trim(),
    role: els.cpRole.value.trim(),
    voiceBaseId: els.cpVoice.value,
    expressiveness: els.cpExpressiveness.value,
    pace: els.cpPace.value,
    customInstructions: els.cpInstructions.value.trim(),
    welcomeGreeting: els.cpGreeting.value.trim()
  };

  const url = editId ? `/api/personas/${encodeURIComponent(editId)}` : '/api/personas';
  const method = editId ? 'PUT' : 'POST';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    closeCustomizerModal();
    await loadPersonas();
    showToast(editId ? `Updated ${payload.name}` : `Added ${payload.name} to directory`);
  }
});

els.cpResetBtn.addEventListener('click', async () => {
  const editId = els.cpEditId.value.trim();
  if (!editId) return;
  await fetch(`/api/personas/${encodeURIComponent(editId)}/reset`, { method: 'POST' });
  closeCustomizerModal();
  await loadPersonas();
  showToast('Reset companion to default');
});

// ==========================================================
// Search, Copy Hotline & Server-Sent Events (SSE)
// ==========================================================

els.directorySearch.addEventListener('input', renderPersonas);

els.copyPhoneBtn.addEventListener('click', () => {
  const num = state.health?.twilioPhoneNumber || els.headerPhone.textContent;
  navigator.clipboard?.writeText(num).catch(() => {});
  showToast(`Copied: ${num}`);
});

function connectEvents() {
  const es = new EventSource('/api/events');

  es.addEventListener('call_started', (ev) => {
    const data = JSON.parse(ev.data);
    if (!String(data.callSid || '').startsWith('sim_')) {
      state.liveCallSid = data.callSid;
      state.livePersonaId = data.persona?.id || 'steady';
      els.consoleLiveDot.classList.add('active');
      els.consoleStatusTitle.textContent = `LIVE PHONE CALL · ${data.persona?.name || 'OTL'} (${data.maskedPhone})`;
      els.transcriptFeed.innerHTML = '';
      if (data.welcomeGreeting) {
        appendMessage({ role: 'assistant', label: data.persona?.name || 'OTL', text: data.welcomeGreeting });
      }
      updateHandsetDisplay(data.persona);
      renderPersonas();
      renderDtmfPads();
    }
    loadHealth();
  });

  es.addEventListener('transcript', (ev) => {
    const data = JSON.parse(ev.data);
    if (data.latencyMs != null) {
      state.stats.latencyMs = data.latencyMs;
      updateStatsUI();
    }
    if (data.callSid && data.callSid === state.liveCallSid) {
      appendMessage({
        role: data.role,
        label: data.role === 'user' ? 'Caller' : data.personaName || 'OTL',
        text: data.text
      });
    }
  });

  es.addEventListener('interrupt', () => {
    state.stats.interrupts += 1;
    updateStatsUI();
  });

  es.addEventListener('persona_switched', (ev) => {
    const data = JSON.parse(ev.data);
    state.stats.switches += 1;
    state.livePersonaId = data.persona?.id || state.livePersonaId;
    if (data.persona) {
      if (state.simWs && state.simWs.readyState === WebSocket.OPEN) {
        els.consoleStatusTitle.textContent = `Browser Preview · ${data.persona.name} (${data.persona.role})`;
      } else if (state.liveCallSid) {
        els.consoleStatusTitle.textContent = `LIVE PHONE CALL · ${data.persona.name} (${data.persona.role})`;
      }
    }
    updateStatsUI();
    updateHandsetDisplay(data.persona);
    renderPersonas();
    renderDtmfPads();
  });

  es.addEventListener('safety_triggered', (ev) => {
    const data = JSON.parse(ev.data);
    state.stats.safety = 'Helpline Given';
    updateStatsUI();
    appendMessage({ role: 'assistant', label: 'OTL Safety Care', text: data.text, extraClass: 'safety' });
  });

  es.addEventListener('sms_escape_triggered', (ev) => {
    const data = JSON.parse(ev.data);
    showBanner(
      els.stealthBanner,
      `Live Stealth SMS "${String(data.codeWord || 'exit').toUpperCase()}" received from ${data.maskedPhone} → Ringing in ${data.delaySeconds}s!`
    );
    loadSchedules();
  });

  es.addEventListener('family_summary_sent', () => {
    loadFamilySummaries();
    showToast('Post-call family summary updated');
  });

  es.addEventListener('call_ended', (ev) => {
    const data = JSON.parse(ev.data);
    if (data.callSid === state.liveCallSid) {
      state.liveCallSid = null;
      els.consoleLiveDot.classList.remove('active');
      els.consoleStatusTitle.textContent = 'Call ended · Ready';
      els.consoleCallMeta.textContent = 'Real calls use ElevenLabs v4 human voices · Ready';
      renderPersonas();
    }
    loadHealth();
    loadCallers();
    loadRecentCalls();
    loadFamilySummaries();
  });
}

// ==========================================================
// Boot
// ==========================================================

async function boot() {
  await Promise.all([
    loadHealth(),
    loadPersonas(),
    loadSettings(),
    loadFamilySummaries(),
    loadSchedules(),
    loadCallers(),
    loadRecentCalls()
  ]);
  connectEvents();
}

boot();
