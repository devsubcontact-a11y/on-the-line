import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import twilio from 'twilio';

import {
  VOICE_CATALOG,
  getAllPersonas,
  getPersonaById,
  createCustomPersona,
  updatePersonaById,
  resetBuiltinPersona,
  serializePersonaPublic
} from './personas.js';
import {
  activeSessions,
  registerSseClient,
  handleConversationRelaySocket,
  switchActiveSessionPersona,
  broadcastEvent
} from './relayHandler.js';
import {
  isTwilioConfigured,
  placeOutboundCall,
  scheduleOutboundCall,
  sendWarmFollowUpSms,
  sendCaregiverSummarySms,
  startSchedulerLoop
} from './scheduler.js';
import { getProviderInfo, generateFamilySummary } from './llm.js';
import {
  getOrCreateCaller,
  listCallsPublic,
  listCallersPublic,
  clearCallerMemory,
  listSchedulesPublic,
  deleteSchedule,
  removeCustomPersona,
  getSettings,
  getSettingsPublic,
  updateSettings,
  listFamilySummaries,
  maskPhone
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getWsUrl(req) {
  const configured = (process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/^http/i, 'ws') + '/ws/relay';
  }
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'wss' : 'ws';
  return `${proto}://${req.headers.host}/ws/relay`;
}

function buildConversationRelayTwiml({
  wsUrl,
  persona,
  welcomeGreeting,
  direction,
  recipientName = '',
  contextNote = '',
  targetPhone = '',
  caregiverPhone = ''
}) {
  const tc = persona.turnConfig || {};
  const langCode = persona.languageCode || 'en-US';
  const attrs = [
    `url="${escapeXml(wsUrl)}"`,
    `ttsProvider="${escapeXml(persona.ttsProvider || 'ElevenLabs')}"`,
    `voice="${escapeXml(persona.voice)}"`,
    `transcriptionProvider="Deepgram"`,
    `speechModel="nova-3-general"`,
    `language="${escapeXml(langCode)}"`,
    `welcomeGreeting="${escapeXml(welcomeGreeting)}"`,
    `welcomeGreetingInterruptible="any"`,
    `interruptible="${escapeXml(tc.interruptible || 'any')}"`,
    `interruptSensitivity="${escapeXml(tc.interruptSensitivity || 'medium')}"`,
    `ignoreBackchannel="${tc.ignoreBackchannel ? 'true' : 'false'}"`,
    `turnDetection="${tc.turnDetection !== false ? 'true' : 'false'}"`,
    `eotThreshold="${escapeXml(String(tc.eotThreshold ?? 0.72))}"`,
    `dtmfDetection="true"`,
    `events="config-updated"`
  ].join(' ');

  const params = [
    ['personaId', persona.id],
    ['direction', direction],
    ['recipientName', recipientName],
    ['contextNote', contextNote],
    ['welcomeGreeting', welcomeGreeting],
    ['targetPhone', targetPhone],
    ['caregiverPhone', caregiverPhone]
  ]
    .filter(([, val]) => val !== '')
    .map(([k, v]) => `      <Parameter name="${escapeXml(k)}" value="${escapeXml(v)}" />`)
    .join('\n');

  const fallbackVoice = persona.fallbackVoice || 'en-US-Journey-F';

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay ${attrs}>
      <Failover ttsProvider="Google" voice="${escapeXml(fallbackVoice)}" />
${params}
    </ConversationRelay>
  </Connect>
</Response>`;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.static(PUBLIC_DIR));

  // Optional Twilio signature validation for production deployments
  function verifyTwilioIfEnabled(req, res, next) {
    if (process.env.TWILIO_VALIDATE_SIGNATURE !== 'true') return next();
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!authToken) return next();
    const signature = req.headers['x-twilio-signature'] || '';
    const baseUrl = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.headers.host}`).replace(/\/+$/, '');
    const fullUrl = `${baseUrl}${req.originalUrl}`;
    const valid = twilio.validateRequest(authToken, signature, fullUrl, req.body || {});
    if (!valid) {
      return res.status(403).send('Invalid Twilio signature');
    }
    return next();
  }

  // ==========================================================
  // Twilio Voice & SMS Webhooks
  // ==========================================================

  app.all('/twilio/voice', verifyTwilioIfEnabled, (req, res) => {
    const direction = (req.query.direction || 'inbound').toString();
    const from = req.body?.From || req.query.from || '';
    const to = req.body?.To || req.query.to || '';
    const targetPhone = direction === 'outbound' ? to : from;

    const caller = targetPhone ? getOrCreateCaller(targetPhone) : null;
    const requestedPersonaId = (req.query.persona || '').toString();
    const persona = getPersonaById(requestedPersonaId || caller?.preferredPersonaId || 'steady');

    const recipientName = (req.query.recipientName || caller?.name || '').toString();
    const contextNote = (req.query.contextNote || '').toString();
    const caregiverPhone = (req.query.caregiverPhone || '').toString();

    let welcomeGreeting = persona.welcomeGreeting;
    if (caller && caller.callCount > 0 && typeof persona.returningGreeting === 'function') {
      welcomeGreeting = persona.returningGreeting(recipientName);
    } else if (recipientName && persona.id === 'nana') {
      welcomeGreeting = `Hello ${recipientName}! [warmly] It's Arthur calling for our afternoon chat. I was just putting the kettle on and thought of you — how has your day been treating you?`;
    }

    const xml = buildConversationRelayTwiml({
      wsUrl: getWsUrl(req),
      persona,
      welcomeGreeting,
      direction,
      recipientName,
      contextNote,
      targetPhone,
      caregiverPhone
    });

    res.type('text/xml').status(200).send(xml);
  });

  /**
   * Stealth SMS-Triggered Escape Call (Twilio SMS -> Outbound ConversationRelay Voice).
   * Quietly text "exit" (or your custom code word, optionally followed by seconds e.g. "exit 15")
   * under the table. Returns an empty <Response/> so no reply text buzzes and blows your cover,
   * then rings your phone 10 seconds later in Escape Call mode!
   */
  app.post('/twilio/sms', verifyTwilioIfEnabled, (req, res) => {
    const from = String(req.body?.From || '').trim();
    const rawBody = String(req.body?.Body || '').trim();
    const lower = rawBody.toLowerCase();
    const settings = getSettings();
    const codeWord = (settings.escapeCodeWord || 'exit').toLowerCase();

    const tokens = lower.split(/\s+/).filter(Boolean);
    const firstWord = tokens[0] || '';
    const isEscapeMatch =
      firstWord === codeWord ||
      firstWord === 'exit' ||
      lower === codeWord;

    if (from && isEscapeMatch) {
      const parsedDelay = tokens[1] && /^\d+$/.test(tokens[1]) ? Number(tokens[1]) : settings.escapeDelaySeconds;
      const delaySeconds = Math.max(0, Math.min(120, Number(parsedDelay ?? 10)));

      try {
        const sched = scheduleOutboundCall({
          to: from,
          personaId: 'escape',
          contextNote: 'Stealth SMS escape trigger — act urgent and give them an easy way out immediately.',
          delaySeconds,
          recurrence: 'once'
        });

        broadcastEvent('sms_escape_triggered', {
          maskedPhone: maskPhone(from),
          codeWord: firstWord,
          delaySeconds,
          scheduleId: sched.id
        });
      } catch (err) {
        console.warn('[sms] Stealth escape schedule failed:', err.message);
      }

      // Empty TwiML response = 100% stealth (no noisy SMS reply buzzing on the table)
      return res.type('text/xml').status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    }

    if (firstWord === 'help') {
      const hint = `Text "${codeWord.toUpperCase()}" for a discreet ${settings.escapeDelaySeconds}s Escape Call from On The Line.`;
      return res
        .type('text/xml')
        .status(200)
        .send(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(hint)}</Message></Response>`);
    }

    return res.type('text/xml').status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  });

  app.post('/twilio/status', verifyTwilioIfEnabled, (req, res) => {
    const { CallSid, CallStatus } = req.body || {};
    if (CallSid) {
      broadcastEvent('call_status', { callSid: CallSid, status: CallStatus });
    }
    res.sendStatus(204);
  });

  // ==========================================================
  // Public REST API & Judge Portal Endpoints
  // ==========================================================

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'On The Line (OTL)',
      twilioConfigured: isTwilioConfigured(),
      twilioPhoneNumber: process.env.TWILIO_PHONE_NUMBER || null,
      publicBaseUrl: process.env.PUBLIC_BASE_URL || null,
      llm: getProviderInfo(),
      activeCallCount: activeSessions.size,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/personas', (_req, res) => {
    res.json({
      personas: getAllPersonas().map(serializePersonaPublic),
      voices: VOICE_CATALOG
    });
  });

  app.post('/api/personas', (req, res) => {
    const {
      name,
      role,
      tagline,
      voiceBaseId,
      voiceId,
      expressiveness,
      pace,
      customInstructions,
      personality,
      welcomeGreeting
    } = req.body || {};
    if (!name) {
      return res.status(400).json({ error: 'Please give your voice companion a name.' });
    }
    const created = createCustomPersona({
      name,
      role,
      tagline,
      voiceBaseId,
      voiceId,
      expressiveness,
      pace,
      customInstructions,
      personality,
      welcomeGreeting
    });
    const pub = serializePersonaPublic(created);
    broadcastEvent('persona_created', { persona: pub });
    res.status(201).json({ persona: pub });
  });

  app.put('/api/personas/:id', (req, res) => {
    const updated = updatePersonaById(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Persona not found' });
    }
    const pub = serializePersonaPublic(updated);
    broadcastEvent('persona_updated', { persona: pub });
    res.json({ persona: pub });
  });

  app.post('/api/personas/:id/reset', (req, res) => {
    resetBuiltinPersona(req.params.id);
    const persona = serializePersonaPublic(getPersonaById(req.params.id));
    broadcastEvent('persona_updated', { persona });
    res.json({ persona });
  });

  app.delete('/api/personas/:id', (req, res) => {
    const ok = removeCustomPersona(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Custom persona not found' });
    res.json({ ok: true });
  });

  // Optional real ElevenLabs voice sample endpoint when ELEVENLABS_API_KEY is configured
  app.post('/api/voices/preview', async (req, res) => {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return res.status(501).json({
        error: 'Add ELEVENLABS_API_KEY to preview real ElevenLabs audio in-browser (note: real Twilio phone calls include ElevenLabs v4 automatically with zero extra key!).'
      });
    }
    const baseId = String(req.body?.voiceBaseId || 'uYXf8XasLslADfZ2MB4u').split('-')[0];
    const text = String(req.body?.text || "Hey... I'm right here on the line with you. Take a breath.").slice(0, 260);
    try {
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(baseId)}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg'
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_flash_v2_5',
          voice_settings: { stability: 0.4, similarity_boost: 0.85 }
        })
      });
      if (!upstream.ok) {
        return res.status(502).json({ error: `ElevenLabs preview error (${upstream.status})` });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.type('audio/mpeg').send(buf);
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  });

  app.post('/api/calls/outbound', async (req, res) => {
    try {
      const { to, personaId, recipientName, contextNote, caregiverPhone, delaySeconds } = req.body || {};
      const delay = Number(delaySeconds || 0);

      if (delay > 0) {
        const sched = scheduleOutboundCall({
          to,
          personaId: personaId || 'escape',
          recipientName,
          contextNote,
          caregiverPhone,
          delaySeconds: delay,
          recurrence: 'once'
        });
        const { phone, caregiverPhone: _cg, ...safeSched } = sched;
        return res.status(202).json({
          scheduled: true,
          delaySeconds: delay,
          schedule: safeSched
        });
      }

      const result = await placeOutboundCall({
        to,
        personaId: personaId || 'escape',
        recipientName,
        contextNote,
        caregiverPhone
      });
      res.status(201).json({ initiated: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/calls/:callSid/switch-persona', (req, res) => {
    const { personaId } = req.body || {};
    const result = switchActiveSessionPersona(req.params.callSid, personaId, 'web-console');
    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }
    res.json(result);
  });

  app.get('/api/calls', (_req, res) => {
    const active = [...activeSessions.values()].map((s) => ({
      callSid: s.callSid,
      direction: s.direction,
      recipientName: s.recipientName,
      persona: serializePersonaPublic(s.persona),
      interruptions: s.interruptions,
      personaSwitches: s.personaSwitches,
      safetyTriggered: s.safetyTriggered,
      transcript: s.transcript
    }));
    res.json({
      active,
      recent: listCallsPublic(25)
    });
  });

  app.get('/api/schedules', (_req, res) => {
    res.json({ schedules: listSchedulesPublic() });
  });

  app.post('/api/schedules', (req, res) => {
    try {
      const { to, personaId, recipientName, contextNote, caregiverPhone, scheduledFor, delaySeconds, recurrence } =
        req.body || {};
      const sched = scheduleOutboundCall({
        to,
        personaId: personaId || 'nana',
        recipientName,
        contextNote,
        caregiverPhone,
        scheduledFor,
        delaySeconds,
        recurrence
      });
      const { phone, caregiverPhone: _cg, ...safeSched } = sched;
      broadcastEvent('schedule_created', { schedule: safeSched });
      res.status(201).json({ schedule: safeSched });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/schedules/:id', (req, res) => {
    const ok = deleteSchedule(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Schedule not found' });
    res.json({ ok: true });
  });

  app.get('/api/settings', (_req, res) => {
    res.json({ settings: getSettingsPublic() });
  });

  app.put('/api/settings', (req, res) => {
    const updated = updateSettings(req.body || {});
    broadcastEvent('settings_updated', { settings: updated });
    res.json({ settings: updated });
  });

  app.get('/api/family-summaries', (_req, res) => {
    res.json({ summaries: listFamilySummaries(20) });
  });

  app.post('/api/stealth/test', (req, res) => {
    try {
      const settings = getSettings();
      const to = String(req.body?.to || '+15550199999').trim();
      const codeWord = String(req.body?.codeWord || settings.escapeCodeWord || 'exit').trim().toLowerCase();
      const delaySeconds = Math.max(0, Math.min(120, Number(req.body?.delaySeconds ?? settings.escapeDelaySeconds ?? 10)));

      const sched = scheduleOutboundCall({
        to,
        personaId: 'escape',
        contextNote: 'Stealth SMS escape trigger — act urgent and give them an easy way out immediately.',
        delaySeconds,
        recurrence: 'once'
      });

      const { phone, caregiverPhone: _cg, ...safeSched } = sched;
      broadcastEvent('sms_escape_triggered', {
        maskedPhone: maskPhone(to),
        codeWord,
        delaySeconds,
        scheduleId: sched.id
      });
      res.status(201).json({ ok: true, codeWord, delaySeconds, schedule: safeSched });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/callers', (_req, res) => {
    res.json({ callers: listCallersPublic() });
  });

  app.delete('/api/callers/:id/memories', (req, res) => {
    const ok = clearCallerMemory(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Caller not found' });
    res.json({ ok: true });
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    registerSseClient(res);
  });

  // Fallback to index.html for root
  app.get('/', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/relay' });

  wss.on('connection', (ws) => {
    handleConversationRelaySocket(ws, {
      onCallEnded: async (session) => {
        const isSim = !session.callerPhone || String(session.callerPhone).startsWith('sim-');
        const hasChat = session.transcript.length >= 2;

        // 1. Nana's Post-Call Family Summary (Outbound/Inbound Voice -> Post-Call Caregiver SMS)
        const settings = getSettings();
        const caregiverTarget = session.caregiverPhone || (session.persona?.id === 'nana' ? settings.caregiverPhone : '');
        if (hasChat && (session.persona?.id === 'nana' || caregiverTarget)) {
          const durationMinutes = Math.max(1, Math.round((Date.now() - (session.startedAtMs || Date.now())) / 60000));
          try {
            const summaryText = await generateFamilySummary({
              personaName: session.persona?.name || 'Arthur',
              recipientName: session.recipientName || session.caller?.name || 'Nana',
              durationMinutes,
              transcript: session.transcript,
              safetyTriggered: session.safetyTriggered
            });
            await sendCaregiverSummarySms({
              to: isSim ? '' : caregiverTarget,
              summaryText,
              personaName: session.persona?.name || 'Arthur',
              recipientName: session.recipientName || session.caller?.name || 'Nana',
              callSid: session.callSid,
              durationMinutes
            });
          } catch (err) {
            console.warn('[family-summary] Skipped:', err.message);
          }
        }

        // 2. Optional warm follow-up SMS to caller for non-Nana real phone calls
        if (!isSim && hasChat && session.persona?.id !== 'nana') {
          sendWarmFollowUpSms({
            to: session.callerPhone,
            persona: session.persona,
            callerName: session.recipientName || session.caller?.name || ''
          });
        }
      }
    });
  });

  return { app, server, wss };
}

// Start server when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createApp();
  startSchedulerLoop(3000);
  server.listen(port, () => {
    const llm = getProviderInfo();
    console.log(`\n  OTL — On The Line is running on http://localhost:${port}`);
    console.log(`  Twilio: ${isTwilioConfigured() ? `Connected (${process.env.TWILIO_PHONE_NUMBER})` : 'Not configured yet (Browser Simulator active)'}`);
    console.log(`  LLM:    ${llm.provider} (${llm.model})\n`);
  });
}
