# On The Line (OTL)

[![License: MIT](https://img.shields.io/badge/License-MIT-1f4e3d.svg)](./LICENSE)

**Always someone on the line.**

**Live Portal:** https://on-the-line-969f.onrender.com

**On The Line (OTL)** is an open-source, voice-first companion switchboard built for the **Twilio Voice AI Hackathon** (**Track 2: The Voice-First NPC**). One real Twilio phone number connects callers to five natural, customizable AI voice companions — with mid-call voice switching, stealth SMS-triggered escape calls, quiet ADHD body doubling, cross-call Caller-ID memory, and privacy-first post-call family SMS updates.

---

## Why We Built It

Loneliness doesn't look like one thing. Sometimes it's crying in a parked car needing a calm voice. Sometimes it's sitting across from a terrible date wishing your phone would ring. Sometimes it's 2 AM trying not to text a toxic ex, staring at a pile of laundry you can't start alone, or sitting in a quiet nursing home room wishing someone would call.

**On The Line** puts a real, warm voice on the other end of one familiar phone number — no app download or login required for callers.

---

## The Five Directory Lines (Press `1`–`5` Mid-Call to Switch)

| Line | Companion | Role | Voice & Pacing | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Maya** | Steady Voice | ElevenLabs v4 · American · Extra Patient | Grounding during anxiety spikes or crying in a parked car |
| **02** | **Sam** | Escape Call | ElevenLabs v4 · American · Quick & Snappy | Believable urgent rescue call to leave an awkward date |
| **03** | **Claire** | Late-Night Mate | ElevenLabs v4 · British · Balanced | 2 AM heartbreak, overthinking, and talking you out of texting an ex |
| **04** | **Arthur** | Daily Check-In | ElevenLabs v4 · American · Extra Patient | Unhurried daily outbound call for seniors + 2-line family SMS update |
| **05** | **Riley** | Body Double | ElevenLabs v4 · Australian · 45s Quiet Focus | Judgment-free quiet company while folding laundry, cleaning, or studying |

Every base companion is **fully customizable** (name, gender, 18 ElevenLabs v4 voices across 8 accents/languages, voice feel, listening patience, and custom instructions), and users can create unlimited custom listings from a 3-step Voice Studio.

---

## Key Twilio Voice + SMS Features

1. **Real-Time Twilio ConversationRelay (`ElevenLabs v4` + `Deepgram Nova-3`)**
   - Token-by-token LLM streaming over WebSocket (`/ws/relay`) with Google TTS `<Failover>`.
   - True barge-in interruption handling (`AbortController` cancels in-flight generation immediately).
   - Dynamic mid-call persona & language switching via Twilio `config` WebSocket messages (keypad `1`–`5` or web console) without hanging up.
2. **Stealth SMS-Triggered Escape Call (`POST /twilio/sms` → Outbound Voice)**
   - Quietly text `"exit"` (or your custom code word, e.g. `"pineapple"` or `"exit 15"`) under the table.
   - Server responds with empty TwiML `<Response></Response>` so your phone **never buzzes** and blows your cover.
   - 10 seconds later, Twilio places an outbound ConversationRelay Escape Call straight to your phone.
3. **Nana's Post-Call Family Update (Outbound Voice → Caregiver SMS)**
   - After a scheduled senior check-in ends, the server summarizes the overall mood in 2 warm lines (never sharing verbatim transcripts) and texts the family caregiver automatically via Twilio SMS:
     > *"Nana chatted with Arthur for 5 mins today — sounded cheerful and was laughing about bingo! No concerns."*
4. **Body Double Quiet Focus Mode**
   - Line 05 (Riley) uses a 45-second silent focus window so callers can work without interruption, paired with an optional 5/10/15/25/45-minute Focus Session Timer in the web portal.
5. **Cross-Call Hashed Caller-ID Memory & Responsible AI Guardrails**
   - Remembers names and life details across calls keyed by SHA-256 hashed phone numbers (clearable anytime).
   - Crisis detection intercepts self-harm distress immediately with spoken helpline numbers (`988`, `13 11 14`, `111`, `116 123`), and companions are always honest if asked whether they are AI.

---

## System Architecture

```mermaid
flowchart LR
  Caller["Caller Phone (Voice & SMS)"] -->|Inbound Call / DTMF 1-5| TwilioVoice["Twilio Programmable Voice"]
  Caller -->|Stealth SMS 'EXIT'| TwilioSMS["Twilio Messaging Webhook (/twilio/sms)"]

  TwilioVoice -->|TwiML + Failover| CR["Twilio ConversationRelay\n(Deepgram Nova-3 STT + ElevenLabs v4 TTS)"]
  CR <-->|Bi-directional WebSocket (/ws/relay)\nTokens, Barge-In, Dynamic Config| Server["Node.js / Express Server (src/server.js)"]

  TwilioSMS -->|Empty TwiML (Silent)\nSchedules 10s Escape Call| Server
  Server -->|Streaming Tokens + AbortSignal| LLM["LLM Provider\n(Gemini / OpenAI / Anthropic)"]
  Server -->|Outbound Voice + Caregiver SMS| TwilioVoice
  Server -->|SSE Live Events & REST API| Portal["White Pages Web Portal (public/)"]
  Server <-->|Atomic JSON Store| Store["Caller Memory, Personas & Schedules"]
```

---

## Quick Start (Local)

### Prerequisites
- Node.js `>= 20`
- An upgraded Twilio account with **ConversationRelay enabled** (`Voice → Settings → General → accept AI/ML addendum`) and a Voice + SMS phone number
- Any one LLM API key: **Google Gemini** (free tier at `aistudio.google.com/apikey`), OpenAI, or Anthropic (or run in zero-key `demo` mode!)

### 1. Install & Run
```bash
git clone https://github.com/devsubcontact-a11y/on-the-line.git
cd on-the-line
npm install
cp .env.example .env
# Add your TWILIO_* and GEMINI_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY) to .env
npm start
```

### 2. Run Automated Tests
```bash
npm test
```
Tests verify `/api/health`, `/api/personas`, ConversationRelay TwiML + ElevenLabs v4 + Google Failover, live WebSocket token streaming, DTMF `config` switching, barge-in interruption, crisis safety guardrails, persona customization, Stealth SMS Escape (`POST /twilio/sms`), and Nana's Post-Call Family Summary.

---

## Deploy Live on Render (5 Minutes)

1. Push this repo to a **public GitHub repository** (keep [`LICENSE`](./LICENSE) at the root so MIT shows in GitHub's About sidebar).
2. In [Render](https://render.com), click **New → Blueprint** and connect your repo (`render.yaml` is preconfigured).
3. Add environment variables in Render:
   - `PUBLIC_BASE_URL` = `https://<your-render-service>.onrender.com` (no trailing slash)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
   - `GEMINI_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`)
   - `TWILIO_VALIDATE_SIGNATURE` = `true`
4. In the **Twilio Console → Phone Numbers → Manage → Active numbers → your number**:
   - **Voice Configuration → A call comes in**: Webhook `https://<your-render-service>.onrender.com/twilio/voice` (`HTTP POST`)
   - **Messaging Configuration → A message comes in**: Webhook `https://<your-render-service>.onrender.com/twilio/sms` (`HTTP POST`)
5. Dial your Twilio number — or open your Render URL and click **Call My Phone**!

> **Judging Tip:** Keep the service awake during judging (Render Starter plan or a keep-alive ping to `/api/health`) so judges' calls pick up on the first ring.

---

## License

MIT — see [`LICENSE`](./LICENSE).
