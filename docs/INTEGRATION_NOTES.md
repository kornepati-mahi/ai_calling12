# Sarvam AI + Cartesia + Groq + VoBiz Integration Notes

> Every endpoint, event, header, and parameter is verified against live provider APIs and official documentation.

---

## 1. Provider Summary & API Keys

| Provider | Purpose | Base URL / Endpoint | Auth Header | Verified Version / Model |
| :--- | :--- | :--- | :--- | :--- |
| **Sarvam AI** | Primary Telugu STT, **Live Conversation & Employee-Builder LLM**, Language Processing (`/text-lid`, `/translate`, `/transliterate`), TTS Fallback & Cloning | `https://api.sarvam.ai` | `api-subscription-key: <key>` | STT: `saaras:v3` (or `saaras:v4` with keyterms)<br>LLM: `sarvam-105b-conversations`<br>TTS fallback: `bulbul:v3` |
| **Cartesia** | Primary Natural Telugu TTS (subject to Telugu voice availability) | `https://api.cartesia.ai` / `wss://api.cartesia.ai` | `Authorization: Bearer <key>` (REST)<br>`X-API-Key: <key>` (WS) | `Cartesia-Version: 2026-08-14`<br>Model: `sonic-3.6` (fallback to Sarvam `bulbul:v3` if unavailable) |
| **Groq** | **Post-Call Report Analysis Only** (`analyzeCall`) + emergency Whisper STT fallback | `https://api.groq.com/openai/v1` | `Authorization: Bearer <key>` | Primary: `qwen/qwen3.8-27b`, Fallback: `openai/gpt-oss-20b` |
| **VoBiz** | Primary Telephony Carrier (India DID, Inbound/Outbound PSTN, Streams, WhatsApp) | `https://api.vobiz.ai/api/v1` | `X-Auth-ID` + `X-Auth-Token` | PSTN Inbound / Outbound, bidirectional 8 kHz mu-law streams |
| **Deepgram** *(optional)* | Secondary STT fallback (only primary when `PREFER_DEEPGRAM_STT=true`) | `https://api.deepgram.com/v1/listen` | `Authorization: Token <key>` | Model: `nova-3`, Language: `te` |

---

## 2. VoBiz Telephony Integration Details

### 2.1 Call XML Generation (Inbound & Outbound Answer)
- **Answer URL**: `POST {PUBLIC_BASE_URL}/vobiz/answer`
- **Hangup URL**: `POST {PUBLIC_BASE_URL}/vobiz/hangup`
- **VobizXML Response**:
  ```xml
  <?xml version="1.0" encoding="UTF-8"?>
  <Response>
    <Record action="{PUBLIC_BASE_URL}/vobiz/recording" recordSession="true" startOnDialAnswer="true" fileFormat="mp3"/>
    <Stream bidirectional="true" keepCallAlive="true">wss://{PUBLIC_HOST}/vobiz-stream?callId={CALL_ID}&amp;token={TOKEN}</Stream>
  </Response>
  ```
- **Fallback URL**: Always configured with a polite Telugu message:
  ```xml
  <Response>
    <Speak language="te-IN">నమస్కారం, ప్రస్తుతం సర్వీస్ అందుబాటులో లేదు. దయచేసి కాసేపటి తర్వాత ప్రయత్నించండి.</Speak>
    <Hangup/>
  </Response>
  ```

### 2.2 WebSocket Protocol (`/vobiz-stream`)
- **Incoming `start` Event Frame**:
  ```json
  {
    "event": "start",
    "sequenceNumber": 0,
    "start": {
      "callId": "cdcdcdcd-0000-1111-2222-333333333333",
      "streamId": "efefefef-0000-1111-2222-333333333333",
      "accountId": "500025",
      "tracks": ["inbound"],
      "mediaFormat": {
        "encoding": "audio/x-mulaw",
        "sampleRate": 8000
      }
    }
  }
  ```
- **Caller Audio Incoming (`media` event)**:
  - Arrives as 20 ms frames (160 bytes at 8 kHz mu-law), ~50 frames per second.
  - Payload is base64 encoded.
- **Agent Audio Outgoing (`playAudio` event)**:
  ```json
  {
    "event": "playAudio",
    "streamId": "{streamId}",
    "media": {
      "payload": "{base64_mulaw_8khz_audio}"
    }
  }
  ```
- **Barge-In / Interruption (`clearAudio` event)**:
  - When speech detector triggers or caller speaks during agent playback, backend sends:
  ```json
  {
    "event": "clearAudio",
    "streamId": "{streamId}"
  }
  ```
  - VoBiz confirms with `clearedAudio` frame, and audio playback halts within < 50ms.

---

## 3. Cartesia Sonic 3.6 Speech & Agent Integration

### 3.1 TTS Streaming WebSocket
- **URL**: `wss://api.cartesia.ai/tts/websocket?cartesia_version=2026-08-14`
- **Auth**: Header `X-API-Key: {CARTESIA_API_KEY}`
- **Generation Request Frame**:
  ```json
  {
    "model_id": "sonic-3.6",
    "transcript": "నమస్కారం అండి, నేను వెంకటేష్ మాట్లాడుతున్నాను.",
    "voice": {
      "mode": "id",
      "id": "82c2afc8-ebbc-4802-8ccf-036dc0fa1e3b"
    },
    "output_format": {
      "container": "raw",
      "encoding": "pcm_mulaw",
      "sample_rate": 8000
    },
    "language": "te",
    "context_id": "ctx-call-1234"
  }
  ```
- **Time to First Audio (TTFA)**: ~1,000 ms to 1,200 ms.
- **Output audio**: Native 8 kHz mu-law streamed in chunks directly compatible with VoBiz `playAudio` (0 transcoding required).

### 3.2 Voice Cloning Limitations
- **Endpoint**: `POST https://api.cartesia.ai/voices/clone`
- **Finding**: Returns HTTP 402 `plan_upgrade_required` when using standard / free tier API keys.
- **Resolution**: Use Sarvam voice cloning or upgrade to Cartesia Paid Tier. Cloned voice records store `consent_attested_at`, IP, and user name before submission.

---

## 4. Speech-to-Text (STT) Engines for Telugu

### 4.1 Deepgram Nova-3 (`te` Monolingual)
- **Endpoint**: `POST https://api.deepgram.com/v1/listen?model=nova-3&language=te&smart_format=true&punctuate=true`
- **Keyterm Boosting**: `keywords=2BHK:2&keywords=బడ్జెట్:2`
- **Latency**: 300 ms - 900 ms per utterance.
- **Accuracy on Benchmark**: **83.3%** standalone.

### 4.2 Sarvam AI Saaras v3 / v4 (`te-IN`) — Primary STT & Language Processing
- **STT Endpoint**: `POST https://api.sarvam.ai/speech-to-text` (`model=saaras:v3` default; `saaras:v4` adds domain `keyterms` up to 50 terms)
- **Language Processing Endpoints**: `POST /text-lid`, `POST /translate`, `POST /transliterate` (implemented in `SarvamProvider`)
- **Header**: `api-subscription-key: {SARVAM_API_KEY}`
- **Latency**: 200 ms - 450 ms per utterance.
- **Accuracy on Benchmark**: **86.7%** standalone.
- **Fallback Chain**: Sarvam AI -> Groq Whisper -> Deepgram Nova-3 (optional).

## 5. Live LLM (Sarvam) & Post-Call Analysis (Groq)

### 5.1 Sarvam Live Conversation & Employee-Builder LLM
- **Provider**: `server/src/providers/ai/sarvam.js` (`SarvamLLMProvider`, default via `getAIProvider()`)
- **Endpoint**: `POST https://api.sarvam.ai/v1/chat/completions` (`api-subscription-key` header)
- **Model**: `sarvam-105b-conversations` (`SARVAM_LLM_MODEL`) — dialogue-tuned, zero reasoning tokens, ~300–400 ms latency, native spoken Telugu.
- **Role**: Live call turns (`pipelineEngine.js`, `mediaStreamService.js`, `browserCallService.js`, `telephony.js`, `callService.js`), chat/test endpoints (`employees.js`), and AI employee creation (`employeeBuilder.js`).

### 5.2 Groq API (Post-Call Report Analysis Only)
- **Provider**: `server/src/providers/ai/groq.js` (`GroqProvider`, via `getAnalysisProvider()`)
- **Endpoint**: `POST https://api.groq.com/openai/v1/chat/completions`
- **Models**: Primary `qwen/qwen3.8-27b` with automatic fallback to `openai/gpt-oss-20b`
- **Gemini Fallback**: Disabled by default (`GROQ_FALLBACK_TO_GEMINI=false`)
- **Role**: Post-call report analysis (`analyzeCall()` — summary, sentiment, intent, outcome, objections, nextAction) plus emergency Whisper STT fallback if Sarvam STT fails. Not used for live call replies.

---

## 6. Readiness Check
Run `npm run check:stack` inside `server/` to verify live API access for Sarvam AI (NLP + LLM), Groq (report analysis), Cartesia Telugu voice availability, and VoBiz Indian phone number availability without exposing credentials.

---

## 7. Engine Adapter Architecture (Live Telephony Stream)

```
Caller / lead (India mobile)
        |
VoBiz number (DID / 140 / 160)  --answer_url / hangup_url-->  Backend (Express)
        |                                                         |
 <Stream bidirectional="true">  <== WSS ==>  /vobiz-stream  (Bridge server)
                                                    |
                                          Engine adapter (per AI employee)
                                           |                      |
                  PipelineEngine (default)             CartesiaLineEngine (optional)
                  VoBiz audio -> Sarvam STT (te)       wss://api.cartesia.ai/agents/
                  -> Sarvam LLM (sarvam-105b-conv)     stream/{agent_id} (English-only hosted STT)
                  -> teluguTtsNormalize + time guard
                  -> Cartesia TTS (sonic-3.6, te)

Post-call: hangup webhook -> CDR + recording fetch -> transcript -> Groq analyzeCall() -> billing
WhatsApp:  VoBiz WhatsApp BSP <-> webhooks <-> conversations/messages <-> Inbox UI
```

### 7.1 `PipelineEngine` (Default for Telugu AI Employees)
- **Path**: `server/src/services/engines/pipelineEngine.js`
- **VAD**: Adaptive noise floor with `750ms/15` short and `900ms/18` normal pause thresholds (prevents cutting off mid-sentence Telugu replies).
- **Pipeline**: Sarvam `saaras:v3`/`v4` (`te-IN`) STT -> Sarvam `sarvam-105b-conversations` LLM -> `fixInvalidTeluguTimes()` & `normalizeTeluguForSpeech()` -> Cartesia `sonic-3.6` (`voice_speed: 0.90`, Sarvam `bulbul:v3` fallback) -> VoBiz `playAudio`.

### 7.2 `CartesiaLineEngine` (Optional / Synced Agents)
- **Path**: `server/src/services/engines/cartesiaLineEngine.js`
- **Protocol**: Calls API WebSocket (`wss://api.cartesia.ai/agents/stream/{agent_id}`)
- **Audio Framing**: Native `mulaw_8000` (8kHz mu-law) bidirectional streaming
- **Events**:
  - `start`: Configures `input_format: mulaw_8000`, employee prompt, greeting, and call metadata.
  - `media_input`: Inbound caller audio frames from VoBiz.
  - `media_output`: Outbound agent audio chunks piped directly to VoBiz `playAudio`.
  - `clear`: Agent interruption signal mapped to VoBiz `clearAudio`.
  - `dtmf`: Touch-tone pass-through.
- **Failover**: If the agent is missing or connection fails, automatically falls back to `PipelineEngine`.

