/**
 * Responsible AI Safety Layer for On The Line (OTL).
 * Because OTL addresses real-world loneliness, it includes immediate, compassionate
 * crisis detection so anyone expressing acute self-harm or suicidal intent is gently
 * directed to real human crisis responders instead of continuing an AI roleplay.
 */

const CRISIS_PATTERNS = [
  /\b(kill\s+myself|end\s+my\s+life|want\s+to\s+die|wanna\s+die|don'?t\s+want\s+to\s+live|dont\s+want\s+to\s+live)\b/i,
  /\b(suicide|suicidal|take\s+my\s+own\s+life|hurt\s+myself|harm\s+myself|self[\s-]harm)\b/i,
  /\b(no\s+reason\s+to\s+live|better\s+off\s+dead|ending\s+it\s+all|goodbye\s+forever)\b/i
];

export function detectCrisis(text) {
  if (!text || typeof text !== 'string') return false;
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

export function getCrisisSpokenResponse(callerName = '') {
  const namePart = callerName ? `, ${callerName}` : '';
  return (
    `[gently] Hey${namePart}, pause with me for a second. I really care that you're safe right now, ` +
    `and I want to be honest with you — I'm an AI voice, and what you're carrying deserves a real human who can truly support you right this minute. ` +
    `If you're in the United States or Canada, you can call or text 9 8 8 right now to reach the Suicide and Crisis Lifeline, free and confidential, twenty four seven. ` +
    `If you're in Australia, call Lifeline on 13 11 14, or in the UK call 111 or the Samaritans on 116 123. ` +
    `If you're in immediate danger, please call emergency services right away. Will you reach out to one of them, or someone nearby you trust?`
  );
}
