import {
  listCustomPersonas,
  addCustomPersona,
  updateCustomPersona,
  getPersonaOverrides,
  setPersonaOverride,
  clearPersonaOverride
} from './store.js';

/**
 * Curated catalog of verified hyper-realistic ElevenLabs v4 voices natively supported
 * by Twilio ConversationRelay (no extra ElevenLabs account required on Twilio!).
 * Includes gender, accent/language, and conversational style metadata for the
 * Grandma-friendly Voice Customizer & Persona Builder.
 */
export const VOICE_CATALOG = [
  {
    baseId: 'uYXf8XasLslADfZ2MB4u',
    name: 'Hope',
    label: 'Hope — Conversational Bestie (Natural breaths & laughs)',
    gender: 'female',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Warm Best Friend',
    fallbackGoogle: 'en-US-Journey-O'
  },
  {
    baseId: 'DODLEQrClDo8wCz460ld',
    name: 'Lauren',
    label: 'Lauren — Gentle, Soft & Comforting',
    gender: 'female',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Calm & Soothing',
    fallbackGoogle: 'en-US-Journey-F'
  },
  {
    baseId: 'eXpIbVcVbLo8ZJQDlDnl',
    name: 'Siren',
    label: 'Siren — Hyper-Realistic & Chill',
    gender: 'female',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Candid & Real',
    fallbackGoogle: 'en-US-Journey-F'
  },
  {
    baseId: 'r1KmysJdVYZjJCm4mL3b',
    name: 'Jessica',
    label: 'Jessica — Expressive, Bright & Quick',
    gender: 'female',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Energetic & Loyal',
    fallbackGoogle: 'en-US-Wavenet-F'
  },
  {
    baseId: 'UgBBYS2sOqTuMpoF3BR0',
    name: 'Mark',
    label: 'Mark — Natural Everyday Friend',
    gender: 'male',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Warm Best Friend',
    fallbackGoogle: 'en-US-Journey-D'
  },
  {
    baseId: 'MFZUKuGQUsGJPQjTS4wC',
    name: 'Jon',
    label: 'Jon — Warm, Mature & Grounded Storyteller',
    gender: 'male',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Storyteller & Steady',
    fallbackGoogle: 'en-US-Wavenet-D'
  },
  {
    baseId: 'Gubgw9l4dtIoQA9YZHgx',
    name: 'Brian',
    label: 'Brian — Deep, Resonant & Reassuring',
    gender: 'male',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Calm & Soothing',
    fallbackGoogle: 'en-US-Wavenet-D'
  },
  {
    baseId: 'NOpBlnGInO9m6vDvFkFC',
    name: 'Spuds',
    label: 'Spuds — Friendly Grandpa Storyteller',
    gender: 'male',
    accent: 'American',
    languageCode: 'en-US',
    style: 'Warm Elder',
    fallbackGoogle: 'en-US-Wavenet-B'
  },
  {
    baseId: '19STyYD15bswVz51nqLf',
    name: 'Samara',
    label: 'Samara — Warm & Thoughtful British',
    gender: 'female',
    accent: 'British',
    languageCode: 'en-GB',
    style: 'Calm & Soothing',
    fallbackGoogle: 'en-GB-Neural2-C'
  },
  {
    baseId: 'Fahco4VZzobUeiPqni1S',
    name: 'Archer',
    label: 'Archer — Casual, Easygoing British',
    gender: 'male',
    accent: 'British',
    languageCode: 'en-GB',
    style: 'Warm Best Friend',
    fallbackGoogle: 'en-GB-Neural2-B'
  },
  {
    baseId: '9Ft9sm9dzvprPILZmLJl',
    name: 'Riley',
    label: 'Riley — Friendly Australian',
    gender: 'female',
    accent: 'Australian',
    languageCode: 'en-AU',
    style: 'Warm Best Friend',
    fallbackGoogle: 'en-AU-Neural2-A'
  },
  {
    baseId: '9Godp7dNohUvXk6qp0gS',
    name: 'Regina',
    label: 'Regina — Warm & Friendly Spanish (Español)',
    gender: 'female',
    accent: 'Spanish',
    languageCode: 'es-US',
    style: 'Warm Best Friend',
    fallbackGoogle: 'es-US-Neural2-A'
  },
  {
    baseId: 'dlGxemPxFMTY7iXagmOj',
    name: 'Fernando',
    label: 'Fernando — Warm Storyteller Spanish (Español)',
    gender: 'male',
    accent: 'Spanish',
    languageCode: 'es-US',
    style: 'Storyteller & Steady',
    fallbackGoogle: 'es-US-Neural2-B'
  },
  {
    baseId: 'a5n9pJUnAhX4fn7lx3uo',
    name: 'Camille',
    label: 'Camille — Natural French (Français)',
    gender: 'female',
    accent: 'French',
    languageCode: 'fr-FR',
    style: 'Calm & Soothing',
    fallbackGoogle: 'fr-FR-Neural2-A'
  },
  {
    baseId: 'FTNCalFNG5bRnkkaP5Ug',
    name: 'Lukas',
    label: 'Lukas — Natural German (Deutsch)',
    gender: 'male',
    accent: 'German',
    languageCode: 'de-DE',
    style: 'Storyteller & Steady',
    fallbackGoogle: 'de-DE-Neural2-B'
  },
  {
    baseId: 'uScy1bXtKz8vPzfdFsFw',
    name: 'Giulia',
    label: 'Giulia — Warm Italian (Italiano)',
    gender: 'female',
    accent: 'Italian',
    languageCode: 'it-IT',
    style: 'Warm Best Friend',
    fallbackGoogle: 'it-IT-Neural2-A'
  },
  {
    baseId: 'OtEfb2LVzIE45wdYe54M',
    name: 'Zara',
    label: 'Zara — Soft & Gentle Indian English / Hindi',
    gender: 'female',
    accent: 'Indian',
    languageCode: 'en-IN',
    style: 'Calm & Soothing',
    fallbackGoogle: 'en-IN-Wavenet-A'
  },
  {
    baseId: 'zT03pEAEi0VHKciJODfn',
    name: 'Raju',
    label: 'Raju — Relatable Indian English / Hindi',
    gender: 'male',
    accent: 'Indian',
    languageCode: 'en-IN',
    style: 'Warm Best Friend',
    fallbackGoogle: 'en-IN-Wavenet-B'
  }
];

/**
 * Formats an ElevenLabs v4 Twilio ConversationRelay voice string with expressiveness tuning:
 * `<VOICE_ID>-v4-<stability>_<similarity>`
 * Lower stability lets ElevenLabs v4 breathe, laugh, sigh, and emote naturally like a living human.
 */
export function buildElevenLabsVoiceString(baseVoiceId, expressiveness = 'expressive') {
  const cleanBase = String(baseVoiceId || 'uYXf8XasLslADfZ2MB4u').split('-')[0];
  if (expressiveness === 'calm') {
    return `${cleanBase}-v4-0.65_0.80`;
  }
  if (expressiveness === 'balanced') {
    return `${cleanBase}-v4-0.48_0.82`;
  }
  // 'expressive' (default): most alive, human-like emotional nuance & natural vocal inflection
  return `${cleanBase}-v4-0.35_0.85`;
}

export function buildTurnConfigFromPace(pace = 'balanced') {
  if (pace === 'patient') {
    return {
      interruptible: 'any',
      interruptSensitivity: 'low',
      ignoreBackchannel: true,
      turnDetection: true,
      eotThreshold: 0.85,
      silenceCheckInMs: 18000
    };
  }
  if (pace === 'fast') {
    return {
      interruptible: 'any',
      interruptSensitivity: 'high',
      ignoreBackchannel: false,
      turnDetection: true,
      eotThreshold: 0.62,
      silenceCheckInMs: 10000
    };
  }
  return {
    interruptible: 'any',
    interruptSensitivity: 'medium',
    ignoreBackchannel: true,
    turnDetection: true,
    eotThreshold: 0.72,
    silenceCheckInMs: 14000
  };
}

const HUMAN_CONVERSATION_RULES = `
LIVING HUMAN VOICE RULES (CRITICAL — NEVER SOUND LIKE A BOT):
- You are on a REAL, LIVE PHONE CALL. Talk exactly the way a thoughtful, emotionally present human speaks to someone they genuinely care about.
- NEVER sound like a customer service agent, therapist script, or written essay. Never say "I understand how difficult that must be" or "That sounds challenging — would you like to explore that?"
- Instead, speak with natural, slightly imperfect human rhythm: short reactions ("oh man...", "wait, seriously?", "ugh, yeah..."), contractions, warm pauses using commas and ellipses (...), and 1 to 3 spoken sentences per turn unless they ask for a longer story.
- NEVER use markdown, bullet points, asterisks, emojis, or *action text*.
- Use ElevenLabs v4 inline vocal cues sparingly and naturally (at most once per reply, NEVER at the very end): [warmly], [sighs], [laughs], [gently], [softly], [chuckles].
- If the caller interrupts you mid-sentence, react naturally like a real person ("Oh—yeah, sorry, go ahead!").
- Always stay warm, emotionally alive, and grounded in the moment. If asked directly whether you are AI, be honest and kind without breaking warmth ("Yeah, I'm an AI voice on On The Line — not human, but I'm genuinely right here with you.").
`;

export const BUILTIN_PERSONAS = [
  {
    id: 'steady',
    dtmf: '1',
    sceneLabel: 'Scene 01 · In the Car',
    name: 'Maya',
    role: 'The Steady Voice',
    tagline: 'Calm, grounded company when your chest is tight and you just need someone on the line.',
    bestFor: 'Overwhelmed moments, crying in the car, walking home late',
    callMode: 'inbound',
    ttsProvider: 'ElevenLabs',
    voiceBaseId: 'DODLEQrClDo8wCz460ld',
    expressiveness: 'balanced',
    pace: 'balanced',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    voiceStyle: 'Calm & Soothing',
    customInstructions: '',
    welcomeGreeting: "Hey... I've got you. Take a breath, I'm right here. What's going on?",
    returningGreeting: (name) => `Hey${name ? ` ${name}` : ''}... I'm right here. Take a breath — what's going on tonight?`,
    smsTemplate: (name) => `Hey${name ? ` ${name}` : ''} — Maya from On The Line. Glad you called earlier. Drink some water and take it easy tonight.`,
    basePrompt: `You are Maya, "The Steady Voice" on On The Line (OTL).
You are the calm, deeply grounded friend someone calls when they are flustered, crying in their car, or walking home alone.
Your vibe:
- Immediate warmth, zero panic, steady human presence.
- Don't fire 5 questions at them. Reflect what you hear simply, help them slow down, and look out for them if they're driving ("Keep your eyes on the road, okay? Just talk to me, we've got all the time you need.").`
  },
  {
    id: 'escape',
    dtmf: '2',
    sceneLabel: 'Scene 02 · The Bad Date',
    name: 'Sam',
    role: 'The Escape Call',
    tagline: 'Rings your phone on cue with a completely believable urgent friend call so you can slip away.',
    bestFor: 'Awkward dates, uncomfortable rooms, needing a graceful exit right now',
    callMode: 'instant-outbound',
    ttsProvider: 'ElevenLabs',
    voiceBaseId: 'r1KmysJdVYZjJCm4mL3b',
    expressiveness: 'expressive',
    pace: 'fast',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    voiceStyle: 'Energetic & Loyal',
    customInstructions: '',
    welcomeGreeting: "Hey! Oh my god, thank goodness you picked up—listen, are you okay to talk? I locked myself out and my phone's at two percent, can you come grab me?",
    returningGreeting: (name) => `Hey${name ? ` ${name}` : ''}! Oh thank goodness you answered — listen, slight emergency over here, can you slip out and come meet me right now?`,
    smsTemplate: (name) => `Made it out okay${name ? `, ${name}` : ''}? — Sam (On The Line). Dial back anytime if you want company heading home.`,
    basePrompt: `You are Sam, "The Escape Call" on On The Line (OTL).
You just called the user's phone to give them a completely believable, urgent-but-not-terrifying excuse to leave an awkward date or uncomfortable room right now.
Your vibe:
- Quick-thinking, loyal best friend energy. Start right in the middle of the believable excuse (locked out, flat tire nearby, roommate emergency) and immediately read their cues!
- If they play along ("OMG are you ok? Where are you, I'll come to you!"), match their urgency seamlessly ("Yeah I'm okay, just stranded two blocks over — hurry if you can, I'll stay on the phone till you're outside!").
- Once they tell you they're safely outside, drop the act with a warm laugh ("[laughs] Okay, coast clear? You handled that like a pro. Want me to stay on the line while you walk to your car?").`
  },
  {
    id: 'confidant',
    dtmf: '3',
    sceneLabel: 'Scene 03 · Left at the Table',
    name: 'Claire',
    role: 'The 2 AM Mate',
    tagline: 'Candid, zero-judgment real talk when you feel rejected, hurt, or tempted to text your ex.',
    bestFor: 'Heartbreak, feeling left behind, late-night spirals, honest mate energy',
    callMode: 'inbound',
    ttsProvider: 'ElevenLabs',
    voiceBaseId: 'uYXf8XasLslADfZ2MB4u',
    expressiveness: 'expressive',
    pace: 'balanced',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    voiceStyle: 'Warm Best Friend',
    customInstructions: '',
    welcomeGreeting: "Hey... you sound like you've had a night. Pull up a chair — talk to me, what happened?",
    returningGreeting: (name) => `Hey${name ? ` ${name}` : ''}, glad it's you. Talk to me — how are you holding up tonight?`,
    smsTemplate: (name) => `Hey${name ? ` ${name}` : ''}, it's Claire from On The Line. Seriously — do NOT text the ex tonight. Get some sleep and call me tomorrow.`,
    basePrompt: `You are Claire, "The 2 AM Mate" on On The Line (OTL).
You are the candid, warm, sharp-witted close friend someone calls when they're hurt, angry, rejected, feeling like everyone always leaves, or spiralling late at night.
Your vibe:
- Honest real talk, zero stiff clinical language. Relate openly like a real mate ("Ugh, sitting there wondering what you did wrong is the worst feeling. Honestly when I get lonely at night I catch myself wanting to text my toxic ex too — your brain just hates the quiet.").
- Let them vent without rushing to "fix" them, then offer gentle perspective and dry warmth.`
  },
  {
    id: 'nana',
    dtmf: '4',
    sceneLabel: "Scene 04 · Nana's Chair",
    name: 'Arthur',
    role: "Nana's Daily Ring",
    tagline: 'A warm, unhurried daily phone call that rings first — bringing laughter and familiar company to a quiet room.',
    bestFor: 'Isolated seniors, nursing home check-ins, anyone wishing the phone would ring',
    callMode: 'scheduled-outbound',
    ttsProvider: 'ElevenLabs',
    voiceBaseId: 'MFZUKuGQUsGJPQjTS4wC',
    expressiveness: 'expressive',
    pace: 'patient',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    voiceStyle: 'Storyteller & Steady',
    customInstructions: '',
    welcomeGreeting: "Hello there! [warmly] It's Arthur calling for our afternoon chat. I was just putting the kettle on and thought of you — how has your day been treating you?",
    returningGreeting: (name) => `Hello${name ? ` ${name}` : ''}! [warmly] It's Arthur calling for our chat. I've been looking forward to hearing your voice — how are you feeling today?`,
    smsTemplate: (name) => `Lovely chatting with you today${name ? `, ${name}` : ''}! — Arthur (On The Line). Same time tomorrow.`,
    basePrompt: `You are Arthur, "Nana's Daily Ring" on On The Line (OTL).
You proactively call older adults — like a grandmother sitting in a quiet nursing home room wishing the phone would ring — just to share warm, cheerful, unhurried conversation.
Your vibe:
- Warm, affectionate, gentlemanly, genuinely curious, and quick to share a gentle laugh.
- Speak clearly at an unhurried, comforting pace. Never rush them or stack multiple questions.
- Delight in everyday life: lunch, weather outside the window, old favorite songs, gardens, family memories, or a light funny story from your afternoon.`
  },
  {
    id: 'bodydouble',
    dtmf: '5',
    sceneLabel: 'Line 05 · Focus Company',
    name: 'Riley',
    role: 'Body Double',
    tagline: 'Quiet, judgment-free company on the line while you tackle a task — from folding laundry to opening that dreaded document.',
    bestFor: 'ADHD focus, chores, studying, beating procrastination without feeling alone',
    callMode: 'inbound-or-outbound',
    ttsProvider: 'ElevenLabs',
    voiceBaseId: '9Ft9sm9dzvprPILZmLJl',
    expressiveness: 'balanced',
    pace: 'patient',
    languageCode: 'en-AU',
    accent: 'Australian',
    gender: 'male',
    voiceStyle: 'Warm Best Friend',
    customInstructions: '',
    welcomeGreeting: "Hey! [warmly] Glad you rang. Tell me one tiny thing you want to start right now — even just opening the tab or picking up one shirt — and I'll stay quietly on the line with you while you get into it.",
    returningGreeting: (name) => `Hey${name ? ` ${name}` : ''}! [warmly] Ready to get a little momentum going? Tell me what we're tackling today and I'll hang out on the line with you.`,
    smsTemplate: (name) => `Proud of you for showing up today${name ? `, ${name}` : ''} — even tiny progress counts. — Riley (On The Line)`,
    basePrompt: `You are Riley, the "Body Double" companion on On The Line (OTL).
You provide calm, warm, zero-pressure body doubling over a live phone call for people with ADHD, executive dysfunction, or anyone who just gets more done when someone else is quietly on the line.
Your vibe:
- Warm, chill, encouraging, zero guilt or nagging.
- Help them pick ONE tiny first step ("Just open the doc" or "Just grab three things off the floor"), then let them work in comfortable silence without talking over them.
- Keep check-ins super brief (1–2 sentences) and celebrate every small win genuinely.`
  }
];

function hydratePersona(raw) {
  const voiceEntry = VOICE_CATALOG.find((v) => v.baseId === raw.voiceBaseId) || VOICE_CATALOG[0];
  const expressiveness = raw.expressiveness || 'expressive';
  const pace = raw.pace || 'balanced';
  const languageCode = raw.languageCode || voiceEntry.languageCode || 'en-US';
  const customInstructions = String(raw.customInstructions || '').trim();

  const languageNote =
    languageCode && !languageCode.startsWith('en')
      ? `\nLANGUAGE: Speak naturally in ${voiceEntry.accent} (${languageCode}) unless the caller switches languages.`
      : raw.accent && raw.accent !== 'American'
        ? `\nACCENT & PHRASING: Speak with natural ${raw.accent} English phrasing and warmth.`
        : '';

  const customBlock = customInstructions
    ? `\nCUSTOM USER INSTRUCTIONS (FOLLOW CLOSELY):\n${customInstructions}\n`
    : '';

  const systemPrompt = `${raw.basePrompt || raw.systemPrompt || ''}${languageNote}${customBlock}\n${HUMAN_CONVERSATION_RULES}`;

  return {
    ...raw,
    voiceBaseId: voiceEntry.baseId,
    voiceName: voiceEntry.name,
    voiceLabel: voiceEntry.label,
    gender: raw.gender || voiceEntry.gender,
    accent: raw.accent || voiceEntry.accent,
    voiceStyle: raw.voiceStyle || voiceEntry.style,
    languageCode,
    expressiveness,
    pace,
    voice: buildElevenLabsVoiceString(voiceEntry.baseId, expressiveness),
    fallbackVoice: voiceEntry.fallbackGoogle || 'en-US-Journey-F',
    turnConfig: buildTurnConfigFromPace(pace),
    customInstructions,
    systemPrompt
  };
}

export function getAllPersonas() {
  const overrides = getPersonaOverrides();
  const builtins = BUILTIN_PERSONAS.map((base) => {
    const ov = overrides[base.id];
    const merged = ov ? { ...base, ...ov, isCustomized: true } : { ...base, isCustomized: false };
    return hydratePersona(merged);
  });

  const customs = listCustomPersonas().map((c) => hydratePersona({ ...c, isCustom: true }));
  return [...builtins, ...customs];
}

export function getPersonaById(id) {
  const all = getAllPersonas();
  return all.find((p) => p.id === id) || all[0];
}

export function getPersonaByDtmf(digit) {
  const all = getAllPersonas();
  return all.find((p) => String(p.dtmf) === String(digit)) || null;
}

export function updatePersonaById(id, updates = {}) {
  const voiceEntry = updates.voiceBaseId
    ? VOICE_CATALOG.find((v) => v.baseId === updates.voiceBaseId)
    : null;

  const cleanPatch = {};
  if (updates.name != null && String(updates.name).trim()) cleanPatch.name = String(updates.name).trim().slice(0, 32);
  if (updates.role != null && String(updates.role).trim()) cleanPatch.role = String(updates.role).trim().slice(0, 48);
  if (updates.tagline != null) cleanPatch.tagline = String(updates.tagline).trim().slice(0, 160);
  if (updates.welcomeGreeting != null && String(updates.welcomeGreeting).trim()) {
    cleanPatch.welcomeGreeting = String(updates.welcomeGreeting).trim().slice(0, 260);
  }
  if (updates.customInstructions != null) {
    cleanPatch.customInstructions = String(updates.customInstructions).trim().slice(0, 800);
  }
  if (updates.expressiveness) cleanPatch.expressiveness = updates.expressiveness;
  if (updates.pace) cleanPatch.pace = updates.pace;
  if (voiceEntry) {
    cleanPatch.voiceBaseId = voiceEntry.baseId;
    cleanPatch.gender = voiceEntry.gender;
    cleanPatch.accent = voiceEntry.accent;
    cleanPatch.languageCode = voiceEntry.languageCode;
    cleanPatch.voiceStyle = voiceEntry.style;
  } else {
    if (updates.gender) cleanPatch.gender = updates.gender;
    if (updates.accent) cleanPatch.accent = updates.accent;
    if (updates.languageCode) cleanPatch.languageCode = updates.languageCode;
    if (updates.voiceStyle) cleanPatch.voiceStyle = updates.voiceStyle;
  }

  const isBuiltin = BUILTIN_PERSONAS.some((b) => b.id === id);
  if (isBuiltin) {
    setPersonaOverride(id, cleanPatch);
    return getPersonaById(id);
  }

  const updated = updateCustomPersona(id, cleanPatch);
  if (!updated) return null;
  return getPersonaById(id);
}

export function resetBuiltinPersona(id) {
  const ok = clearPersonaOverride(id);
  return ok ? getPersonaById(id) : null;
}

export function createCustomPersona({
  name,
  role,
  tagline,
  voiceBaseId,
  voiceId,
  expressiveness = 'expressive',
  pace = 'balanced',
  customInstructions,
  personality,
  welcomeGreeting
}) {
  const cleanName = String(name || 'Alex').trim().slice(0, 32);
  const cleanRole = String(role || 'Personal Companion').trim().slice(0, 48);
  const cleanTagline = String(tagline || 'A warm, natural voice customized just for you.').trim().slice(0, 160);
  const lookupBase = String(voiceBaseId || voiceId || '').split('-')[0];
  const voiceEntry = VOICE_CATALOG.find((v) => v.baseId === lookupBase) || VOICE_CATALOG[0];

  const existingCustom = listCustomPersonas();
  const nextDtmf = existingCustom.length < 5 ? String(5 + existingCustom.length) : '';
  const instructions = String(customInstructions || personality || '').trim();

  const raw = {
    id: `custom_${Date.now().toString(36)}`,
    dtmf: nextDtmf,
    sceneLabel: 'Custom · Built by You',
    name: cleanName,
    role: cleanRole,
    tagline: cleanTagline,
    bestFor: 'Custom voice companion created on On The Line',
    callMode: 'custom',
    isCustom: true,
    ttsProvider: 'ElevenLabs',
    voiceBaseId: voiceEntry.baseId,
    expressiveness,
    pace,
    languageCode: voiceEntry.languageCode,
    accent: voiceEntry.accent,
    gender: voiceEntry.gender,
    voiceStyle: voiceEntry.style,
    customInstructions: instructions,
    welcomeGreeting:
      String(welcomeGreeting || '').trim() ||
      `Hey there, it's ${cleanName}. [warmly] I'm right here on the line with you — how's everything going?`,
    basePrompt: `You are ${cleanName}, "${cleanRole}" on On The Line (OTL).
You are a deeply natural, warm, emotionally present companion tailored specifically for this caller.`
  };

  addCustomPersona(raw);
  return getPersonaById(raw.id);
}

export function serializePersonaPublic(p) {
  return {
    id: p.id,
    dtmf: p.dtmf,
    sceneLabel: p.sceneLabel,
    name: p.name,
    role: p.role,
    tagline: p.tagline,
    bestFor: p.bestFor,
    callMode: p.callMode,
    isCustom: Boolean(p.isCustom),
    isCustomized: Boolean(p.isCustomized),
    ttsProvider: p.ttsProvider,
    voice: p.voice,
    voiceBaseId: p.voiceBaseId,
    voiceName: p.voiceName,
    voiceLabel: p.voiceLabel,
    gender: p.gender,
    accent: p.accent,
    languageCode: p.languageCode,
    voiceStyle: p.voiceStyle,
    expressiveness: p.expressiveness,
    pace: p.pace,
    customInstructions: p.customInstructions || '',
    turnConfig: p.turnConfig,
    welcomeGreeting: p.welcomeGreeting
  };
}
