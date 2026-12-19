/**
 * Unified streaming LLM adapter for On The Line (OTL).
 * Automatically detects and supports:
 *   - OpenAI (Chat Completions SSE streaming)
 *   - Google Gemini (streamGenerateContent SSE streaming)
 *   - Anthropic Claude (Messages API SSE streaming)
 *   - Built-in Persona Demo Mode (zero-key local fallback for instant testing)
 *
 * Every provider supports AbortSignal so Twilio ConversationRelay barge-in
 * interrupts cancel in-flight token generation immediately.
 */

export function resolveProvider() {
  const configured = (process.env.LLM_PROVIDER || 'auto').toLowerCase().trim();
  if (configured !== 'auto') return configured;
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return 'demo';
}

export function getProviderInfo() {
  const provider = resolveProvider();
  const modelMap = {
    openai: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    gemini: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    anthropic: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
    demo: 'otl-local-demo'
  };
  return {
    provider,
    model: modelMap[provider] || 'otl-local-demo',
    configured: provider !== 'demo'
  };
}

/**
 * Stream a persona reply token-by-token.
 * Calls `onToken(chunk)` as text arrives and returns the full assembled string.
 */
export async function streamReply({
  systemPrompt,
  messages,
  persona,
  signal,
  onToken
}) {
  const provider = resolveProvider();
  try {
    if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      return await streamOpenAI({ systemPrompt, messages, signal, onToken });
    }
    if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
      return await streamGemini({ systemPrompt, messages, signal, onToken });
    }
    if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
      return await streamAnthropic({ systemPrompt, messages, signal, onToken });
    }
    return await streamDemoFallback({ messages, persona, signal, onToken });
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
    console.error(`[llm:${provider}] Streaming error, falling back gracefully:`, err.message);
    return await streamDemoFallback({ messages, persona, signal, onToken });
  }
}

async function streamOpenAI({ systemPrompt, messages, signal, onToken }) {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.85,
      max_tokens: 220,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map((m) => ({ role: m.role, content: m.content }))
      ]
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`OpenAI HTTP ${res.status}: ${body.slice(0, 180)}`);
  }

  let fullText = '';
  for await (const dataLine of iterateSSE(res.body, signal)) {
    if (dataLine === '[DONE]') break;
    try {
      const json = JSON.parse(dataLine);
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) {
        fullText += delta;
        onToken(delta);
      }
    } catch {
      // Ignore partial keepalive chunks
    }
  }
  return fullText.trim();
}

async function streamGemini({ systemPrompt, messages, signal, onToken }) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));

  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 240
      }
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 180)}`);
  }

  let fullText = '';
  for await (const dataLine of iterateSSE(res.body, signal)) {
    try {
      const json = JSON.parse(dataLine);
      const parts = json.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.text) {
          fullText += part.text;
          onToken(part.text);
        }
      }
    } catch {
      // Ignore partial keepalive chunks
    }
  }
  return fullText.trim();
}

async function streamAnthropic({ systemPrompt, messages, signal, onToken }) {
  const model = process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 220,
      temperature: 0.85,
      stream: true,
      system: systemPrompt,
      messages: messages.map((m) => ({ role: m.role, content: m.content }))
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic HTTP ${res.status}: ${body.slice(0, 180)}`);
  }

  let fullText = '';
  for await (const dataLine of iterateSSE(res.body, signal)) {
    try {
      const json = JSON.parse(dataLine);
      if (json.type === 'content_block_delta' && json.delta?.text) {
        fullText += json.delta.text;
        onToken(json.delta.text);
      }
    } catch {
      // Ignore non-delta SSE events
    }
  }
  return fullText.trim();
}

async function* iterateSSE(readableStream, signal) {
  const reader = readableStream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('data:')) {
          const payload = trimmed.slice(5).trim();
          if (payload) yield payload;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Natural, persona-authentic local streaming fallback when no LLM API key is configured.
 * Lets non-coders and judges test the entire flow (streaming tokens, interruptions,
 * persona switching, Caller-ID memory) immediately out of the box.
 */
async function streamDemoFallback({ messages, persona, signal, onToken }) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const lower = lastUser.toLowerCase();
  const id = persona?.id || 'steady';

  let reply = '';

  if (id === 'escape') {
    if (/(outside|car|left|made it|safe|gone|walking)/.test(lower)) {
      reply = "[laughs] Okay, coast clear? You played that off like a pro. Seriously, do you want me to stay on the line while you walk to your car?";
    } else if (/(coming|where|okay|ok|on my way|hang on|sorry)/.test(lower)) {
      reply = "Yeah I'm okay, just stranded two blocks over by the corner coffee shop — hurry if you can, I'll stay right here on the phone till you're outside!";
    } else {
      reply = "Hey, just tell them your friend locked themselves out down the street and grab your jacket — I'll keep talking so it sounds completely real. Are you heading for the door?";
    }
  } else if (id === 'confidant') {
    if (/(ex|text|call him|call her|toxic)/.test(lower)) {
      reply = "[sighs] Step away from the phone, seriously. When it gets quiet at night your brain tries to rewrite history — you don't actually miss them, you just hate feeling lonely right now.";
    } else if (/(date|left|leave|wrong|everyone|alone|hurt|angry)/.test(lower)) {
      reply = "[sighs] Ugh, sitting there wondering what you did wrong is honestly the worst feeling. Listen, someone walking out says way more about their chaos than your worth. Tell me what actually happened.";
    } else {
      reply = "I hear you, really. Nights like this hit way harder than people admit — I'm not going anywhere, let it all out.";
    }
  } else if (id === 'nana') {
    if (/(tea|coffee|lunch|dinner|eat|soup|biscuit|garden|rose|flower|weather|rain|sun)/.test(lower)) {
      reply = "[warmly] Oh, that sounds lovely! You know, I just burned my toast ten minutes ago watching a cheeky little robin on the fence. Tell me more — what else has been brightening your afternoon?";
    } else if (/(lonely|quiet|nobody|no one|miss|sad|waiting)/.test(lower)) {
      reply = "[warmly] Oh, I know how loud a quiet room can get, sweetheart. That's exactly why I wanted to ring you today — I've got nowhere else to be, and I'd much rather spend the afternoon with you.";
    } else {
      reply = "[laughs] Well I'm awfully glad you picked up! Hearing your voice just made my whole afternoon. What's been on your mind today?";
    }
  } else if (id === 'bodydouble') {
    if (/(done|finish|did it|folded|sent|cleaned)/.test(lower)) {
      reply = "[warmly] Yes!! Look at you go — that counts as a real win. Want to take a quick breather or knock out one more tiny thing while I stay on the line?";
    } else if (/(laundry|clean|dish|desk|room|email|doc|study|work|start)/.test(lower)) {
      reply = "[warmly] Solid pick. Just do the first two minutes — don't worry about finishing the whole thing. I'll stay nice and quiet on the line with you while you get rolling.";
    } else {
      reply = "[warmly] No pressure at all — pick one tiny two-minute step and I'll just hang out quietly on the line with you while you do it.";
    }
  } else {
    if (/(car|driv|cry|shake|panic|upset|fluster|breathe|can'?t)/.test(lower)) {
      reply = "[gently] Hey, keep your eyes on the road or pull over when you can, okay? Take one slow breath in with me... and let it out. You don't have to explain everything at once, I'm right here.";
    } else {
      reply = "[warmly] That sounds like a lot to carry all by yourself. You don't have to rush — just talk to me, I'm listening.";
    }
  }

  // Stream word-by-word with realistic token pacing so ConversationRelay & UI feel genuinely live
  const words = reply.split(/(\s+)/);
  let assembled = '';
  for (const chunk of words) {
    if (signal?.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    assembled += chunk;
    onToken(chunk);
    await new Promise((r) => setTimeout(r, 18));
  }
  return assembled.trim();
}

/**
 * Generate a warm, privacy-respecting 2-line family SMS summary after Nana's call
 * (never a full transcript — just the overall mood, highlights, and reassurance).
 */
export async function generateFamilySummary({
  personaName = 'Arthur',
  recipientName = 'Nana',
  durationMinutes = 3,
  transcript = [],
  safetyTriggered = false
}) {
  const who = recipientName || 'Nana';
  const mins = Math.max(1, Math.round(durationMinutes || 1));
  const minLabel = mins === 1 ? '1 min' : `${mins} mins`;
  const userLines = transcript
    .filter((t) => t.role === 'user')
    .map((t) => t.text)
    .join(' ');

  if (safetyTriggered) {
    return `${who} chatted with ${personaName} for ${minLabel} today and seemed a bit overwhelmed. It might be a good time to give ${who} a quick personal check-in call.`;
  }

  const provider = resolveProvider();
  if (provider !== 'demo' && transcript.length >= 2) {
    const snippet = transcript
      .slice(-12)
      .map((t) => `${t.role === 'user' ? who : personaName}: ${t.text}`)
      .join('\n');

    const systemPrompt =
      'You write a warm, reassuring 2-sentence SMS update for a family caregiver after their elderly loved one finished a companion phone call. ' +
      'NEVER quote verbatim transcript lines or make medical/clinical claims. ' +
      'Mention the caller name, companion name, approximate call length, general mood/highlights, and end with "No concerns." unless distress was expressed.';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let out = '';
      await streamReply({
        systemPrompt,
        messages: [
          {
            role: 'user',
            content: `Caller: ${who}\nCompanion: ${personaName}\nLength: ${minLabel}\nConversation:\n${snippet}\n\nWrite the 2-sentence family SMS now:`
          }
        ],
        persona: { id: 'nana', name: personaName },
        signal: controller.signal,
        onToken: (tok) => {
          out += tok;
        }
      });
      clearTimeout(timeout);
      const cleaned = out.replace(/^["']|["']$/g, '').trim();
      if (cleaned.length >= 20) return cleaned;
    } catch {
      // Fall through to warm local summary
    }
  }

  // Warm local summary (works even in demo mode without an LLM key)
  const lower = userLines.toLowerCase();
  let highlight = 'sounded warm and in good spirits';
  if (/bingo|cards|game|puzzle/.test(lower)) {
    highlight = 'sounded cheerful and was laughing about bingo and games';
  } else if (/garden|rose|flower|bird|weather|sun/.test(lower)) {
    highlight = 'sounded bright and enjoyed chatting about the garden and weather';
  } else if (/tea|coffee|biscuit|soup|lunch|dinner|cake/.test(lower)) {
    highlight = 'sounded relaxed and chatted over a lovely cuppa';
  } else if (/grand|family|daughter|son|visit/.test(lower)) {
    highlight = 'sounded happy and spoke warmly about family';
  } else if (/lonely|quiet|sad|miss/.test(lower)) {
    highlight = 'started off a little quiet but warmed right up by the end of the chat';
  }

  return `${who} chatted with ${personaName} for ${minLabel} today — ${highlight}! No concerns.`;
}

