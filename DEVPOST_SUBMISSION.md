# On The Line (OTL) — Devpost Submission Copy

Copy-paste ready fields for the **Twilio Voice AI Hackathon** on Devpost (**Track 2: The Voice-First NPC**).

---

## Project Name
**On The Line (OTL)**

## Tagline (max ~100 chars)
Always someone on the line — one phone number, five lifelike voice companions powered by Twilio Voice + SMS.

## Track
**Track 2: The Voice-First NPC**

---

## Inspiration
Loneliness doesn't look like just one thing. Sometimes it's crying in a parked car wishing someone would just breathe with you. Sometimes it's sitting across from a terrible date praying your phone will ring. Sometimes it's 2 AM trying not to text a toxic ex, staring at a pile of laundry you can't start alone, or sitting in a quiet nursing home room wishing the phone would ring.

Most AI tools make you open an app, log in, and stare at a chat box. When you actually feel alone, you don't want a chatbot — you want a real phone call. We built **On The Line (OTL)** so one ordinary phone number gives anyone, of any age, a warm, natural voice on the other end of the line.

---

## What It Does
**On The Line (OTL)** is an interchangeable Voice-First companion switchboard styled like a modern-vintage **White Pages** directory, powered by **Twilio ConversationRelay** and **Twilio Messaging**:

- **Five Lifelike Personas on One Number (Press `1`–`5` Mid-Call to Switch):**
  - **01 · Maya (Steady Voice):** Grounded, patient calm when you're overwhelmed or crying in a parked car.
  - **02 · Sam (Escape Call):** Quick, believable urgent rescue call to get you out of a bad date or awkward meeting.
  - **03 · Claire (Late-Night Mate):** Sharp, warm 2 AM confidant who listens without judgment and talks you out of texting your ex.
  - **04 · Arthur (Daily Check-In):** Unhurried daily outbound call that rings older loved ones first so a quiet room comes alive with laughter.
  - **05 · Riley (Body Double):** Quiet, zero-guilt company on the line while you fold laundry, clean, or open that dreaded document (with a 45-second silent focus window and optional Focus Timer).
- **Stealth SMS-Triggered Escape Call (`Twilio SMS → Outbound Voice`):** Stuck on a bad date? Quietly text `"exit"` (or your own custom code word) to the Twilio number under the table. The server sends an empty TwiML response so your phone **never buzzes** — and 10 seconds later your phone rings with Sam ready to rescue you.
- **Nana's Post-Call Family Update (`Outbound Voice → Caregiver SMS`):** After a senior check-in call ends, OTL sends a warm, privacy-respecting 2-line mood summary to their family via Twilio SMS (never a creepy transcript): *"Nana chatted with Arthur for 5 mins today — sounded cheerful and was laughing about bingo! No concerns."*
- **3-Step Voice Studio (Grandma-Friendly Customization):** Every base persona can be customized — name, gender, 18 ElevenLabs v4 voices across 8 accents/languages, voice feel, listening patience, and custom instructions — or users can add their own listings from scratch.
- **Cross-Call Memory & Responsible AI:** Remembers callers' names and life details across calls via hashed Caller ID (clearable anytime), includes immediate crisis helpline guardrails (`988`, `13 11 14`, `111`, `116 123`), and is always honest if asked whether it is AI.

---

## How We Built It
- **Twilio ConversationRelay (`ElevenLabs v4` + `Deepgram Nova-3`):** Handles real-time speech-to-text, expressive human-like text-to-speech (`<voiceId>-v4-<stability>_<similarity>`), turn detection (`eotThreshold` tuned per persona from `0.62` for Escape Call to `0.85` for Nana), and automatic Google TTS `<Failover>`.
- **Live Mid-Call Voice & Language Switching:** Pressing `1`–`5` on the phone keypad (or clicking in the web switchboard) sends a real Twilio ConversationRelay `config` WebSocket message to swap voice, accent/language, and turn sensitivity without dropping the call.
- **Streaming LLM + Instant Barge-In:** Token-by-token streaming from Gemini / OpenAI / Anthropic over Node.js `ws`, with `AbortController` immediately cancelling in-flight generation whenever a caller interrupts.
- **Twilio Messaging + Outbound Voice Scheduler:** Inbound SMS webhook (`/twilio/sms`) arms silent Escape Calls, while an outbound call scheduler powers 10-second rescues, recurring daily check-ins, and post-call caregiver SMS updates.
- **Zero-Build White Pages Web Portal:** Vanilla HTML/CSS/ESM frontend with real-time Server-Sent Events (`/api/events`) and an in-browser WebSocket simulator for instant testing.

---

## Challenges We Ran Into
- **Making voices sound genuinely human, not robotic:** Tuning ElevenLabs v4 stability/similarity parameters, persona-specific turn-taking thresholds, and conversational prompt rules (natural contractions, short spoken rhythm, subtle inline vocal cues like `[warmly]` and `[laughs]`, zero essay formatting).
- **Keeping Stealth Escape truly stealth:** Returning an empty `<Response></Response>` on `/twilio/sms` so no confirmation text buzzes on the table while scheduling an outbound ConversationRelay call 10 seconds later.
- **Balancing warmth with privacy for senior check-ins:** Summarizing Nana's call into 2 warm mood lines instead of exposing private transcripts.

---

## Accomplishments That We're Proud Of
- Turning one Twilio phone number into five deeply distinct, emotionally resonant companions — plus a dead-simple Voice Studio anyone can use.
- Seamless Twilio Voice + SMS loops (Stealth `"EXIT"` SMS → Outbound Voice, and Outbound Senior Voice → Post-Call Caregiver SMS).
- Full automated test suite (`npm test`) verifying TwiML, WebSocket streaming, DTMF `config` switching, barge-in, crisis safety, Stealth SMS, and Nana's Family Summary.

---

## What's Next
- Native mobile speed-dial widget and Apple Watch / Android quick-tap Escape trigger.
- Optional ambient background soundscapes (rain, cozy café, quiet study room) for Body Double sessions.
- Multi-language family summaries and calendar-synced daily check-ins for elder care communities.

---

## How Judges Can Test It
1. **Call directly:** Dial our live Twilio number: `+<YOUR_TWILIO_NUMBER>` (press `1`–`5` on your keypad anytime to switch companions mid-call!).
2. **No-login Outbound Call:** Open our live web portal at https://on-the-line-969f.onrender.com, enter your phone number in **Call My Phone**, pick any persona, and hit **Place Outbound Call Now**.
3. **Test Stealth SMS Escape:** Text `EXIT` to our Twilio number — no reply text will buzz, and 10 seconds later Sam will ring you.
4. **Test Nana's Family Summary:** Add your mobile number under **Post-Call Family Update**, take a quick call with Arthur (Line 04), hang up, and watch the 2-line warm summary arrive by SMS.
