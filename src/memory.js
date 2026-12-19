import { addCallerMemories } from './store.js';

/**
 * Build a concise, natural memory prompt section injected into the active persona's
 * system instructions so the NPC genuinely remembers the caller across calls.
 */
export function buildMemoryPrompt({ caller, recipientName = '', contextNote = '' }) {
  const lines = [];
  const name = recipientName || caller?.name || '';

  if (name) {
    lines.push(`- Caller's name: ${name}`);
  }
  if (caller && caller.callCount > 1) {
    lines.push(`- This is call #${caller.callCount} with this person — they are a returning caller, so greet them with natural familiarity.`);
  }
  if (contextNote) {
    lines.push(`- Specific context for THIS call: ${contextNote}`);
  }
  if (caller?.memories?.length) {
    lines.push('- Remembered details from past calls (weave in naturally ONLY if relevant, never recite like a database):');
    for (const mem of caller.memories.slice(-8)) {
      lines.push(`  * ${mem.text}`);
    }
  }

  if (!lines.length) return '';
  return `\nCALLER CONTEXT & MEMORY:\n${lines.join('\n')}\n`;
}

/**
 * Lightweight, zero-blocking episodic memory extractor run at the end of a call.
 * Extracts caller name and key personal details so the next call feels genuinely remembered.
 */
export function extractAndSaveMemories(phone, transcript = []) {
  if (!phone || !transcript.length) return [];

  const userUtterances = transcript
    .filter((t) => t.role === 'user' && t.text)
    .map((t) => t.text.trim());

  if (!userUtterances.length) return [];

  const combined = userUtterances.join(' ');
  let detectedName = '';
  const facts = [];

  // Extract caller name ("my name is ...", "I'm Margaret", "call me Sam")
  const nameMatch = combined.match(/\b(?:[Mm]y name is|[Cc]all me|[Tt]his is|[Ii]['’]?m)\s+([A-Z][a-z]{1,18})\b/);
  const stopWords = new Set(['Just', 'Really', 'Feeling', 'So', 'Fine', 'Okay', 'Ok', 'Good', 'Tired', 'Sorry', 'Here', 'Going', 'Trying', 'Lonely', 'Sad', 'Angry', 'Upset', 'Not']);
  if (nameMatch && !stopWords.has(nameMatch[1])) {
    detectedName = nameMatch[1];
  }

  // Extract meaningful personal cues
  const patterns = [
    { re: /\b(?:my\s+(?:cat|dog|pet|daughter|son|grandson|granddaughter|mom|dad|sister|brother|partner|ex|friend)\b[^.!?]{0,60})/gi },
    { re: /\b(?:i\s+(?:love|enjoy|miss|work\s+as|live\s+in|have\s+a)\b[^.!?]{3,65})/gi },
    { re: /\b(?:bad date|left me on a date|walked out|nursing home|roses|garden|interview|moving|new job)\b[^.!?]{0,50}/gi }
  ];

  for (const { re } of patterns) {
    const matches = combined.match(re) || [];
    for (const m of matches.slice(0, 2)) {
      const cleaned = m.replace(/\s+/g, ' ').trim();
      if (cleaned.length >= 8) {
        facts.push(cleaned.charAt(0).toUpperCase() + cleaned.slice(1));
      }
    }
  }

  // If no pattern hit, store a compact gist of the most substantive utterance
  if (!facts.length) {
    const longest = [...userUtterances].sort((a, b) => b.length - a.length)[0];
    if (longest && longest.length >= 16) {
      facts.push(`Shared on last call: "${longest.slice(0, 110)}${longest.length > 110 ? '…' : ''}"`);
    }
  }

  addCallerMemories(phone, facts.slice(0, 4), detectedName);
  return facts;
}
