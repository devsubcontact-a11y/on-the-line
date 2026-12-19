import { getPersonaById, getPersonaByDtmf, serializePersonaPublic } from './personas.js';
import { streamReply } from './llm.js';
import { buildMemoryPrompt, extractAndSaveMemories } from './memory.js';
import { detectCrisis, getCrisisSpokenResponse } from './safety.js';
import {
  getOrCreateCaller,
  updateCaller,
  recordCallStart,
  updateCallRecord,
  maskPhone
} from './store.js';

/**
 * Active Twilio ConversationRelay call sessions indexed by callSid.
 * Enables live mid-call persona/voice switching from the Web Console!
 */
export const activeSessions = new Map();

/**
 * Connected Server-Sent Events (SSE) clients watching the Live Call Console.
 */
const sseClients = new Set();

export function registerSseClient(res) {
  sseClients.add(res);
  res.on('close', () => sseClients.delete(res));
}

export function broadcastEvent(eventType, payload) {
  const data = JSON.stringify({ eventType, timestamp: new Date().toISOString(), ...payload });
  for (const res of sseClients) {
    try {
      res.write(`event: ${eventType}\ndata: ${data}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/**
 * Send a Twilio ConversationRelay `config` message over the live WebSocket
 * to seamlessly switch TTS voice and turn-taking sensitivity mid-call without dropping!
 */
export function sendDynamicPersonaConfig(ws, persona) {
  const langCode = persona.languageCode || 'en-US';
  const cfg = {
    type: 'config',
    language: {
      code: langCode,
      ttsProvider: persona.ttsProvider || 'ElevenLabs',
      voice: persona.voice,
      transcriptionProvider: 'Deepgram',
      speechModel: 'nova-3-general'
    },
    session: {
      ttsLanguage: langCode,
      transcriptionLanguage: langCode,
      interruptible: persona.turnConfig?.interruptible || 'any',
      interruptSensitivity: persona.turnConfig?.interruptSensitivity || 'medium',
      ignoreBackchannel: Boolean(persona.turnConfig?.ignoreBackchannel),
      turnDetection: persona.turnConfig?.turnDetection !== false,
      eotThreshold: persona.turnConfig?.eotThreshold ?? 0.72
    }
  };
  sendJson(ws, cfg);
}

/**
 * Switch an active call's NPC persona live (triggered by DTMF 1-4 or Web Console click).
 */
export function switchActiveSessionPersona(callSid, newPersonaId, source = 'console') {
  const session = activeSessions.get(callSid);
  if (!session) return { ok: false, error: 'Active call session not found' };

  const nextPersona = getPersonaById(newPersonaId);
  if (!nextPersona) return { ok: false, error: 'Persona not found' };

  // Abort any in-flight generation before switching voice
  if (session.abortController) {
    session.abortController.abort();
    session.abortController = null;
  }

  session.persona = nextPersona;
  session.personaSwitches += 1;

  // Persist caller's preferred persona for future calls
  if (session.callerPhone) {
    updateCaller(session.callerPhone, { preferredPersonaId: nextPersona.id });
  }

  // Send real Twilio ConversationRelay dynamic config update
  sendDynamicPersonaConfig(session.ws, nextPersona);

  const handoffLine = `[warmly] Hey, it's ${nextPersona.name} jumping on the line now. ${
    nextPersona.id === 'nana'
      ? "Take your time, I'm right here with my cup of tea — how's your afternoon going?"
      : nextPersona.id === 'escape'
        ? "Alright, give me the cue — do you need an urgent rescue right now?"
        : nextPersona.id === 'confidant'
          ? "Alright, talk to me — what's really going on?"
          : nextPersona.id === 'bodydouble'
            ? "Tell me one tiny thing we're tackling and I'll stay quietly on the line while you work."
            : "Take a breath, I've got you. What's on your mind?"
  }`;

  // Speak the handoff in the new voice immediately
  sendJson(session.ws, { type: 'text', token: handoffLine, last: true });
  session.history.push({ role: 'assistant', content: handoffLine });
  session.transcript.push({
    role: 'assistant',
    personaName: nextPersona.name,
    text: handoffLine,
    ts: new Date().toISOString()
  });

  updateCallRecord(callSid, (call) => {
    call.personaId = nextPersona.id;
    call.personaName = nextPersona.name;
    call.personaSwitches = session.personaSwitches;
    call.transcript = session.transcript;
  });

  broadcastEvent('persona_switched', {
    callSid,
    source,
    persona: serializePersonaPublic(nextPersona),
    handoffLine
  });

  return { ok: true, persona: serializePersonaPublic(nextPersona) };
}

/**
 * Attach a Twilio ConversationRelay WebSocket connection to our Voice-First NPC engine.
 */
export function handleConversationRelaySocket(ws, { onCallEnded } = {}) {
  let session = null;

  function resetSilenceTimer() {
    if (!session) return;
    if (session.silenceTimer) clearTimeout(session.silenceTimer);
    const delayMs =
      session.persona?.id === 'bodydouble'
        ? 45000
        : session.persona?.turnConfig?.silenceCheckInMs || 15000;
    session.silenceTimer = setTimeout(() => {
      if (!session || session.isGenerating || session.silenceCheckIns >= 2) return;
      session.silenceCheckIns += 1;

      const gentleNudge =
        session.persona.id === 'nana'
          ? "[warmly] No rush at all, sweetheart... I'm still right here whenever you're ready."
          : session.persona.id === 'escape'
            ? "Hey, still with me? Say the word if you're walking out now."
            : session.persona.id === 'bodydouble'
              ? "[softly] Still right here with you... how's that task going? No need to answer if you're in the zone."
              : "[gently] Take your time... no pressure to fill the silence, I'm still right here on the line.";

      sendJson(session.ws, { type: 'text', token: gentleNudge, last: true });
      session.history.push({ role: 'assistant', content: gentleNudge });
      session.transcript.push({
        role: 'assistant',
        personaName: session.persona.name,
        text: gentleNudge,
        event: 'silence_checkin',
        ts: new Date().toISOString()
      });
      broadcastEvent('transcript', {
        callSid: session.callSid,
        role: 'assistant',
        personaName: session.persona.name,
        text: gentleNudge,
        event: 'silence_checkin'
      });
    }, delayMs);
  }

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (msg.type) {
      case 'setup': {
        const params = msg.customParameters || {};
        const direction = params.direction || msg.direction || 'inbound';
        const callerPhone = direction === 'outbound' ? (msg.to || params.targetPhone || '') : (msg.from || '');
        const recipientName = params.recipientName || '';
        const contextNote = params.contextNote || '';
        const caregiverPhone = params.caregiverPhone || '';

        const caller = getOrCreateCaller(callerPhone, recipientName);
        updateCaller(callerPhone, {
          callCount: (caller.callCount || 0) + 1,
          lastCallAt: new Date().toISOString()
        });

        const initialPersonaId = params.personaId || caller.preferredPersonaId || 'steady';
        const persona = getPersonaById(initialPersonaId);
        const callSid = msg.callSid || `ws_${Date.now()}`;

        session = {
          ws,
          callSid,
          sessionId: msg.sessionId,
          direction,
          callerPhone,
          caregiverPhone,
          caller,
          recipientName: recipientName || caller.name || '',
          contextNote,
          persona,
          startedAtMs: Date.now(),
          history: [],
          transcript: [],
          latencies: [],
          interruptions: 0,
          personaSwitches: 0,
          safetyTriggered: false,
          isGenerating: false,
          abortController: null,
          silenceTimer: null,
          silenceCheckIns: 0
        };

        activeSessions.set(callSid, session);

        recordCallStart({
          callSid,
          direction,
          personaId: persona.id,
          personaName: persona.name,
          callerId: caller.id,
          maskedPhone: maskPhone(callerPhone),
          recipientName: session.recipientName,
          contextNote
        });

        // Record the welcome greeting played by TwiML into conversation history
        if (params.welcomeGreeting) {
          session.history.push({ role: 'assistant', content: params.welcomeGreeting });
          session.transcript.push({
            role: 'assistant',
            personaName: persona.name,
            text: params.welcomeGreeting,
            ts: new Date().toISOString()
          });
        }

        broadcastEvent('call_started', {
          callSid,
          direction,
          maskedPhone: maskPhone(callerPhone),
          recipientName: session.recipientName,
          persona: serializePersonaPublic(persona),
          callerMemoryCount: caller.memories?.length || 0,
          memories: caller.memories || [],
          welcomeGreeting: params.welcomeGreeting || ''
        });

        resetSilenceTimer();
        break;
      }

      case 'prompt': {
        if (!session) break;
        // Wait for complete utterance unless Twilio sent final prompt
        if (msg.last === false) break;

        const userText = String(msg.voicePrompt || '').trim();
        if (!userText) break;

        if (session.silenceTimer) clearTimeout(session.silenceTimer);
        session.silenceCheckIns = 0;

        // Abort any stale generation if another prompt arrived rapidly
        if (session.abortController) {
          session.abortController.abort();
        }

        session.history.push({ role: 'user', content: userText });
        session.transcript.push({
          role: 'user',
          text: userText,
          ts: new Date().toISOString()
        });

        broadcastEvent('transcript', {
          callSid: session.callSid,
          role: 'user',
          text: userText
        });

        // 1. Responsible AI Crisis Safety Check FIRST
        if (detectCrisis(userText)) {
          session.safetyTriggered = true;
          const crisisReply = getCrisisSpokenResponse(session.recipientName);
          sendJson(ws, { type: 'text', token: crisisReply, last: true, interruptible: true });
          session.history.push({ role: 'assistant', content: crisisReply });
          session.transcript.push({
            role: 'assistant',
            personaName: 'OTL Safety Care',
            text: crisisReply,
            event: 'safety_guardrail',
            ts: new Date().toISOString()
          });
          updateCallRecord(session.callSid, (c) => {
            c.safetyTriggered = true;
            c.transcript = session.transcript;
          });
          broadcastEvent('safety_triggered', {
            callSid: session.callSid,
            text: crisisReply
          });
          resetSilenceTimer();
          break;
        }

        // 2. Stream Persona Response via LLM -> Twilio ConversationRelay
        const abortController = new AbortController();
        session.abortController = abortController;
        session.isGenerating = true;
        const turnStart = Date.now();
        let firstTokenMs = null;

        const fullSystemPrompt =
          session.persona.systemPrompt +
          buildMemoryPrompt({
            caller: session.caller,
            recipientName: session.recipientName,
            contextNote: session.contextNote
          });

        try {
          const fullReply = await streamReply({
            systemPrompt: fullSystemPrompt,
            messages: session.history.slice(-16),
            persona: session.persona,
            signal: abortController.signal,
            onToken: (token) => {
              if (abortController.signal.aborted) return;
              if (firstTokenMs === null) {
                firstTokenMs = Date.now() - turnStart;
                session.latencies.push(firstTokenMs);
              }
              sendJson(ws, {
                type: 'text',
                token,
                last: false,
                interruptible: true
              });
            }
          });

          if (!abortController.signal.aborted) {
            // Signal end of spoken utterance to Twilio ConversationRelay
            sendJson(ws, { type: 'text', token: '', last: true });

            if (fullReply) {
              session.history.push({ role: 'assistant', content: fullReply });
              session.transcript.push({
                role: 'assistant',
                personaName: session.persona.name,
                text: fullReply,
                latencyMs: firstTokenMs,
                ts: new Date().toISOString()
              });

              const avgLatency = session.latencies.length
                ? Math.round(session.latencies.reduce((a, b) => a + b, 0) / session.latencies.length)
                : null;

              updateCallRecord(session.callSid, (c) => {
                c.transcript = session.transcript;
                c.avgLatencyMs = avgLatency;
              });

              broadcastEvent('transcript', {
                callSid: session.callSid,
                role: 'assistant',
                personaName: session.persona.name,
                text: fullReply,
                latencyMs: firstTokenMs
              });
            }
          }
        } catch (err) {
          if (err?.name !== 'AbortError') {
            console.error('[relay] Turn error:', err.message);
          }
        } finally {
          if (session.abortController === abortController) {
            session.abortController = null;
          }
          session.isGenerating = false;
          resetSilenceTimer();
        }
        break;
      }

      case 'interrupt': {
        if (!session) break;
        // True barge-in: immediately stop LLM token streaming & record what caller actually heard
        if (session.abortController) {
          session.abortController.abort();
          session.abortController = null;
        }
        session.isGenerating = false;
        session.interruptions += 1;

        const heardSoFar = String(msg.utteranceUntilInterrupt || '').trim();
        if (heardSoFar) {
          session.history.push({
            role: 'assistant',
            content: `${heardSoFar} [interrupted by caller]`
          });
        }

        updateCallRecord(session.callSid, (c) => {
          c.interruptions = session.interruptions;
        });

        broadcastEvent('interrupt', {
          callSid: session.callSid,
          utteranceUntilInterrupt: heardSoFar,
          durationUntilInterruptMs: msg.durationUntilInterruptMs || 0,
          totalInterruptions: session.interruptions
        });
        break;
      }

      case 'dtmf': {
        if (!session) break;
        const digit = String(msg.digit || '');
        const targetPersona = getPersonaByDtmf(digit);
        if (targetPersona) {
          switchActiveSessionPersona(session.callSid, targetPersona.id, `dtmf-${digit}`);
        }
        break;
      }

      case 'info': {
        if (!session) break;
        broadcastEvent('relay_info', {
          callSid: session.callSid,
          name: msg.name,
          value: msg.value
        });
        break;
      }

      case 'error': {
        console.warn('[relay] Twilio error event:', msg.description);
        if (session) {
          broadcastEvent('relay_error', {
            callSid: session.callSid,
            description: msg.description
          });
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    if (!session) return;
    if (session.silenceTimer) clearTimeout(session.silenceTimer);
    if (session.abortController) session.abortController.abort();

    activeSessions.delete(session.callSid);

    const savedFacts = extractAndSaveMemories(session.callerPhone, session.transcript);
    updateCallRecord(session.callSid, (c) => {
      c.status = 'completed';
      c.endedAt = new Date().toISOString();
      c.transcript = session.transcript;
    });

    broadcastEvent('call_ended', {
      callSid: session.callSid,
      personaName: session.persona.name,
      savedMemories: savedFacts
    });

    if (typeof onCallEnded === 'function') {
      onCallEnded(session);
    }
  });
}
