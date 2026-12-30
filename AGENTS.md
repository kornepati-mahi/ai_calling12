# AGENTS.md

## MySQL database

This project uses **MySQL / MariaDB** (local XAMPP `ai_calling_platform` via `mysql2/promise`).

- **Client:** `server/src/config/db.js` (`getPool`, `query`, `queryAll`, `queryOne`, `insert`, `upsert`, `update`, `withTransaction`, `testConnection`, `isDuplicateKeyError`).
- **Schema & migrations:** `server/src/db/schema.js` and `server/src/db/migrations/20261023_wallet_ledger_number_orders.js`.
- **Credentials:** read from `server/.env` (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`). Never hardcode or commit keys or passwords.

## Voice & Telephony Stack

1. **Sarvam AI** (`SARVAM_API_KEY`): primary Telugu STT (`saaras:v3`/`v4`), **primary live conversation & employee-builder LLM** (`sarvam-105b-conversations` via `server/src/providers/ai/sarvam.js`), Telugu NLP (`/text-lid`, `/translate`, `/transliterate`), and TTS fallback (`bulbul:v3`).
2. **Cartesia** (`CARTESIA_API_KEY`): primary natural Telugu TTS (`sonic-3.6`), normalized via `server/src/services/teluguTtsNormalize.js`, falls back to Sarvam TTS if unavailable.
3. **Groq API** (`GROQ_API_KEY`): **post-call report analysis only** (`getAnalysisProvider()` → `analyzeCall()`; `qwen/qwen3.8-27b` → `openai/gpt-oss-20b`), plus emergency Whisper STT fallback.
4. **VoBiz** (`VOBIZ_AUTH_ID`, `VOBIZ_AUTH_TOKEN`): default telephony carrier for inbound/outbound India PSTN calls.
