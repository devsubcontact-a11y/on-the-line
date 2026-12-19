import twilio from 'twilio';
import { getPersonaById } from './personas.js';
import {
  createSchedule,
  getDueSchedules,
  updateSchedule,
  normalizePhone,
  recordFamilySummary
} from './store.js';
import { broadcastEvent } from './relayHandler.js';

let twilioClient = null;
const outboundTimestamps = [];

export function getTwilioClient() {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  if (!twilioClient) {
    twilioClient = twilio(sid, token);
  }
  return twilioClient;
}

export function isTwilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
  );
}

function checkOutboundRateLimit() {
  const maxPerHour = Number(process.env.MAX_OUTBOUND_PER_HOUR || 20);
  const cutoff = Date.now() - 60 * 60 * 1000;
  while (outboundTimestamps.length && outboundTimestamps[0] < cutoff) {
    outboundTimestamps.shift();
  }
  if (outboundTimestamps.length >= maxPerHour) {
    return false;
  }
  outboundTimestamps.push(Date.now());
  return true;
}

/**
 * Place a real outbound Twilio Voice call that immediately connects the recipient
 * to the chosen On The Line (OTL) persona via ConversationRelay.
 */
export async function placeOutboundCall({
  to,
  personaId = 'escape',
  recipientName = '',
  contextNote = '',
  caregiverPhone = ''
}) {
  const cleanTo = normalizePhone(to);
  if (!cleanTo || cleanTo.length < 8) {
    throw new Error('Please enter a valid phone number in international E.164 format (e.g., +14155551234).');
  }

  const client = getTwilioClient();
  const from = process.env.TWILIO_PHONE_NUMBER;
  const baseUrl = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');

  if (!client || !from) {
    throw new Error('Twilio credentials are not configured yet. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER to .env.');
  }
  if (!baseUrl || !baseUrl.startsWith('https://')) {
    throw new Error('PUBLIC_BASE_URL must be a public https:// URL (e.g. Render, Railway, or ngrok) so Twilio can connect to your server.');
  }
  if (!checkOutboundRateLimit()) {
    throw new Error('Hourly demo outbound call limit reached. Please try again later.');
  }

  const persona = getPersonaById(personaId);
  const qs = new URLSearchParams({
    persona: persona.id,
    direction: 'outbound',
    recipientName: recipientName || '',
    contextNote: contextNote || '',
    caregiverPhone: caregiverPhone ? normalizePhone(caregiverPhone) : ''
  });

  const call = await client.calls.create({
    to: cleanTo,
    from,
    url: `${baseUrl}/twilio/voice?${qs.toString()}`,
    method: 'POST',
    statusCallback: `${baseUrl}/twilio/status`,
    statusCallbackMethod: 'POST'
  });

  broadcastEvent('outbound_initiated', {
    callSid: call.sid,
    personaId: persona.id,
    personaName: persona.name,
    recipientName
  });

  return { callSid: call.sid, personaId: persona.id, personaName: persona.name };
}

/**
 * Schedule an outbound call (either a 10-second Escape Call delay or a future
 * Daily Ring for Nana!).
 */
export function scheduleOutboundCall({
  to,
  personaId,
  recipientName = '',
  contextNote = '',
  caregiverPhone = '',
  delaySeconds = 0,
  scheduledFor = null,
  recurrence = 'once'
}) {
  const cleanTo = normalizePhone(to);
  if (!cleanTo || cleanTo.length < 8) {
    throw new Error('Please enter a valid phone number in E.164 format (e.g., +14155551234).');
  }

  const targetTime = scheduledFor
    ? new Date(scheduledFor)
    : new Date(Date.now() + Math.max(0, Number(delaySeconds) || 0) * 1000);

  if (Number.isNaN(targetTime.getTime())) {
    throw new Error('Invalid schedule date/time.');
  }

  return createSchedule({
    recipientName,
    phone: cleanTo,
    caregiverPhone,
    personaId: getPersonaById(personaId).id,
    contextNote,
    scheduledFor: targetTime.toISOString(),
    recurrence: recurrence === 'daily' ? 'daily' : 'once'
  });
}

/**
 * Send a warm optional post-call SMS note via Twilio Messaging.
 */
export async function sendWarmFollowUpSms({ to, persona, callerName = '' }) {
  if (process.env.ENABLE_SMS_FOLLOWUP === 'false') return null;
  if (!to || String(to).startsWith('sim-')) return null;

  const client = getTwilioClient();
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!client || !from) return null;

  const body =
    typeof persona.smsTemplate === 'function'
      ? persona.smsTemplate(callerName)
      : `Good talking with you${callerName ? `, ${callerName}` : ''}! — ${persona.name} (On The Line).`;

  try {
    const msg = await client.messages.create({ to, from, body });
    broadcastEvent('sms_sent', { personaName: persona.name, messageSid: msg.sid });
    return msg.sid;
  } catch (err) {
    console.warn('[sms] Skipped post-call SMS:', err.message);
    return null;
  }
}

/**
 * Send Nana's warm 2-line post-call vibe summary via Twilio SMS to her family caregiver,
 * and always record + broadcast it to the live dashboard.
 */
export async function sendCaregiverSummarySms({
  to,
  summaryText,
  personaName = 'Arthur',
  recipientName = 'Nana',
  callSid = null,
  durationMinutes = 1
}) {
  const cleanTo = to ? normalizePhone(to) : '';
  let smsSent = false;
  let messageSid = null;

  if (cleanTo && cleanTo.length >= 8 && process.env.ENABLE_SMS_FOLLOWUP !== 'false') {
    const client = getTwilioClient();
    const from = process.env.TWILIO_PHONE_NUMBER;
    if (client && from) {
      try {
        const msg = await client.messages.create({
          to: cleanTo,
          from,
          body: summaryText
        });
        smsSent = true;
        messageSid = msg.sid;
      } catch (err) {
        console.warn('[sms] Failed to send caregiver summary SMS:', err.message);
      }
    }
  }

  const saved = recordFamilySummary({
    callSid,
    recipientName,
    personaName,
    durationMinutes,
    summaryText,
    caregiverPhone: cleanTo,
    smsSent,
    messageSid
  });

  broadcastEvent('family_summary_sent', { summary: saved });
  return saved;
}

/**
 * Background ticker that fires due scheduled calls (Escape Call delays & Nana's Daily Ring).
 */
export function startSchedulerLoop(intervalMs = 3000) {
  const timer = setInterval(async () => {
    const due = getDueSchedules(Date.now());
    for (const item of due) {
      updateSchedule(item.id, { status: 'calling' });
      try {
        const res = await placeOutboundCall({
          to: item.phone,
          personaId: item.personaId,
          recipientName: item.recipientName,
          contextNote: item.contextNote,
          caregiverPhone: item.caregiverPhone || ''
        });

        if (item.recurrence === 'daily') {
          const nextDay = new Date(new Date(item.scheduledFor).getTime() + 24 * 60 * 60 * 1000);
          updateSchedule(item.id, {
            status: 'scheduled',
            callSid: res.callSid,
            scheduledFor: nextDay.toISOString(),
            error: null
          });
        } else {
          updateSchedule(item.id, {
            status: 'completed',
            callSid: res.callSid,
            error: null
          });
        }
      } catch (err) {
        updateSchedule(item.id, {
          status: 'failed',
          error: err.message
        });
        broadcastEvent('schedule_error', { id: item.id, error: err.message });
      }
    }
  }, intervalMs);

  timer.unref?.();
  return timer;
}
