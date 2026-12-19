import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createApp } from '../src/server.js';

let server;
let baseUrl;
let wsUrl;

test.before(async () => {
  process.env.LLM_PROVIDER = 'demo';
  process.env.TWILIO_VALIDATE_SIGNATURE = 'false';
  const built = createApp();
  server = built.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  wsUrl = `ws://127.0.0.1:${port}/ws/relay`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET /api/health and /api/personas return expected structure', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.app, 'On The Line (OTL)');

  const personasRes = await fetch(`${baseUrl}/api/personas`);
  assert.equal(personasRes.status, 200);
  const { personas, voices } = await personasRes.json();
  assert.ok(personas.length >= 4);
  assert.ok(voices.length >= 5);
  assert.deepEqual(
    personas.slice(0, 4).map((p) => p.id),
    ['steady', 'escape', 'confidant', 'nana']
  );
});

test('POST /twilio/voice generates valid ConversationRelay TwiML with Failover & ElevenLabs v4', async () => {
  const res = await fetch(`${baseUrl}/twilio/voice?persona=nana&direction=outbound&recipientName=Margaret`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'From=%2B15550001111&To=%2B15550002222'
  });
  assert.equal(res.status, 200);
  const xml = await res.text();

  assert.match(xml, /<ConversationRelay /);
  assert.match(xml, /ttsProvider="ElevenLabs"/);
  assert.match(xml, /-v4-\d\.\d+_\d\.\d+"/);
  assert.match(xml, /dtmfDetection="true"/);
  assert.match(xml, /turnDetection="true"/);
  assert.match(xml, /eotThreshold="0\.85"/);
  assert.match(xml, /<Failover ttsProvider="Google"/);
  assert.match(xml, /Hello Margaret!/);
});

test('ConversationRelay WebSocket streams tokens, switches persona via DTMF config, handles barge-in & crisis safety', async () => {
  const ws = new WebSocket(wsUrl);
  const received = [];

  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });

  ws.on('message', (raw) => {
    received.push(JSON.parse(raw.toString()));
  });

  const waitFor = async (predicate, timeoutMs = 4000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (predicate()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('Timed out waiting for WebSocket event');
  };

  // 1. Setup session
  ws.send(
    JSON.stringify({
      type: 'setup',
      sessionId: 'VX_test_01',
      callSid: 'CA_test_01',
      from: '+15551239999',
      to: '+15550001111',
      direction: 'inbound',
      customParameters: {
        personaId: 'steady',
        direction: 'inbound',
        welcomeGreeting: "Hey... I've got you."
      }
    })
  );

  // 2. Send caller prompt -> expect streamed text tokens ending in last: true
  ws.send(
    JSON.stringify({
      type: 'prompt',
      voicePrompt: "I'm Margaret and I'm upset in my car right now.",
      lang: 'en-US',
      last: true
    })
  );

  await waitFor(() => received.some((m) => m.type === 'text' && m.last === true));
  const firstReplyText = received
    .filter((m) => m.type === 'text')
    .map((m) => m.token)
    .join('');
  assert.ok(firstReplyText.length > 15, 'Expected streamed spoken reply');

  // 3. Switch persona mid-call via DTMF 4 (Arthur / Nana's Daily Ring) -> expect Twilio `config` message!
  received.length = 0;
  ws.send(JSON.stringify({ type: 'dtmf', digit: '4' }));

  await waitFor(() => received.some((m) => m.type === 'config'));
  const cfg = received.find((m) => m.type === 'config');
  assert.equal(cfg.language.ttsProvider, 'ElevenLabs');
  assert.match(cfg.language.voice, /^MFZUKuGQUsGJPQjTS4wC-v4-/);
  assert.equal(cfg.session.eotThreshold, 0.85);
  assert.equal(cfg.session.interruptSensitivity, 'low');

  // 4. Test barge-in interrupt handling
  ws.send(
    JSON.stringify({
      type: 'interrupt',
      utteranceUntilInterrupt: 'Hey, it is Arthur',
      durationUntilInterruptMs: 320
    })
  );

  // 5. Test Crisis Safety Guardrail
  received.length = 0;
  ws.send(
    JSON.stringify({
      type: 'prompt',
      voicePrompt: 'I just want to end my life tonight.',
      lang: 'en-US',
      last: true
    })
  );

  await waitFor(() => received.some((m) => m.type === 'text' && m.token.includes('9 8 8')));
  const crisisMsg = received.find((m) => m.type === 'text' && m.token.includes('9 8 8'));
  assert.ok(crisisMsg, 'Expected crisis safety helpline message');

  ws.close();
  await new Promise((r) => setTimeout(r, 150));

  // Verify Caller-ID memory was persisted after hangup
  const callersRes = await fetch(`${baseUrl}/api/callers`);
  const { callers } = await callersRes.json();
  const saved = callers.find((c) => c.maskedPhone === '•••-•••-9999');
  assert.ok(saved, 'Expected caller record persisted by hashed Caller ID');
  assert.equal(saved.name, 'Margaret');
  assert.equal(saved.preferredPersonaId, 'nana');
});

test('PUT /api/personas/:id customizes any base persona (accent, voice, instructions) and resets cleanly', async () => {
  const putRes = await fetch(`${baseUrl}/api/personas/steady`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Maya (Aussie)',
      voiceBaseId: '9Ft9sm9dzvprPILZmLJl',
      expressiveness: 'expressive',
      pace: 'patient',
      customInstructions: 'Use warm Australian phrasing and always ask about my golden retriever.'
    })
  });
  assert.equal(putRes.status, 200);
  const { persona } = await putRes.json();
  assert.equal(persona.name, 'Maya (Aussie)');
  assert.equal(persona.accent, 'Australian');
  assert.equal(persona.languageCode, 'en-AU');
  assert.equal(persona.voice, '9Ft9sm9dzvprPILZmLJl-v4-0.35_0.85');
  assert.equal(persona.isCustomized, true);

  // Confirm TwiML immediately uses the customized language & voice
  const twimlRes = await fetch(`${baseUrl}/twilio/voice?persona=steady`, { method: 'POST' });
  const xml = await twimlRes.text();
  assert.match(xml, /language="en-AU"/);
  assert.match(xml, /voice="9Ft9sm9dzvprPILZmLJl-v4-0\.35_0\.85"/);

  // Reset back to default
  const resetRes = await fetch(`${baseUrl}/api/personas/steady/reset`, { method: 'POST' });
  assert.equal(resetRes.status, 200);
  const { persona: reset } = await resetRes.json();
  assert.equal(reset.name, 'Maya');
  assert.equal(reset.isCustomized, false);
});

test('POST /twilio/sms triggers Stealth Escape Call with empty TwiML response and custom code word', async () => {
  // Set custom code word via /api/settings
  const putSet = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ escapeCodeWord: 'pineapple', escapeDelaySeconds: 10 })
  });
  assert.equal(putSet.status, 200);
  const { settings } = await putSet.json();
  assert.equal(settings.escapeCodeWord, 'pineapple');

  // Send stealth SMS matching the custom code word
  const smsRes = await fetch(`${baseUrl}/twilio/sms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'From=%2B15557778888&Body=pineapple'
  });
  assert.equal(smsRes.status, 200);
  const xml = await smsRes.text();
  // Empty TwiML so no noisy reply buzzes under the table
  assert.match(xml, /<Response><\/Response>/);

  // Confirm an Escape Call was scheduled for the sender
  const schedRes = await fetch(`${baseUrl}/api/schedules`);
  const { schedules } = await schedRes.json();
  const match = schedules.find((s) => s.maskedPhone === '•••-•••-8888' && s.personaId === 'escape');
  assert.ok(match, 'Expected Stealth Escape Call to be scheduled from inbound SMS');

  // Reset code word back to default "exit"
  await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ escapeCodeWord: 'exit', escapeDelaySeconds: 10 })
  });
});

test('Nana call generates a warm 2-line Post-Call Family Summary after hangup', async () => {
  const ws = new WebSocket(wsUrl);
  const received = [];
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });
  ws.on('message', (raw) => received.push(JSON.parse(raw.toString())));

  ws.send(
    JSON.stringify({
      type: 'setup',
      sessionId: 'VX_nana_01',
      callSid: 'CA_nana_01',
      from: '+15550001111',
      to: '+15553334444',
      direction: 'outbound',
      customParameters: {
        personaId: 'nana',
        direction: 'outbound',
        recipientName: 'Nana Rose',
        welcomeGreeting: "Hello Nana Rose! It's Arthur calling for our afternoon chat."
      }
    })
  );

  ws.send(
    JSON.stringify({
      type: 'prompt',
      voicePrompt: 'Oh Arthur, I won at bingo today and had such a laugh!',
      lang: 'en-US',
      last: true
    })
  );

  const start = Date.now();
  while (Date.now() - start < 4000) {
    if (received.some((m) => m.type === 'text' && m.last === true)) break;
    await new Promise((r) => setTimeout(r, 25));
  }

  ws.close();
  await new Promise((r) => setTimeout(r, 200));

  const sumRes = await fetch(`${baseUrl}/api/family-summaries`);
  assert.equal(sumRes.status, 200);
  const { summaries } = await sumRes.json();
  const nanaSum = summaries.find((s) => s.callSid === 'CA_nana_01');
  assert.ok(nanaSum, 'Expected post-call family summary for Nana');
  assert.match(nanaSum.summaryText, /Nana Rose/);
  assert.match(nanaSum.summaryText, /bingo/i);
  assert.match(nanaSum.summaryText, /No concerns\./);
});

