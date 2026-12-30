const config = require('../../config/env');
const { AppError } = require('../../utils/errors');

const SARVAM_BASE = 'https://api.sarvam.ai';
const DEFAULT_MODEL = 'sarvam-105b-conversations';
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503]);

/**
 * SarvamLLMProvider
 *
 * Uses Sarvam AI's OpenAI-compatible `/v1/chat/completions` endpoint with
 * `sarvam-105b-conversations` (voice/dialogue-tuned, zero reasoning tokens,
 * ~300-400 ms latency, native spoken Telugu).
 *
 * Post-call report analysis (`analyzeCall`) delegates to GroqProvider per
 * platform configuration (Sarvam = STT + live LLM, Cartesia = TTS, Groq = reports).
 */
class SarvamLLMProvider {
  constructor() {
    this.baseUrl = SARVAM_BASE;
    this.apiKey = process.env.SARVAM_API_KEY || config.providers.sarvam.apiKey || '';
    this.model = process.env.SARVAM_LLM_MODEL || config.providers.sarvam.llmModel || DEFAULT_MODEL;
    this.defaultTemperature = 0.35;
  }

  #assertKey() {
    const key = this.apiKey || process.env.SARVAM_API_KEY || config.providers.sarvam.apiKey;
    if (!key) {
      throw new AppError('Sarvam API key not configured (SARVAM_API_KEY)', 500, 'SARVAM_NOT_CONFIGURED');
    }
    this.apiKey = key;
    return key;
  }

  #buildMessages(messages = [], opts = {}) {
    const out = [];
    if (opts.systemPrompt) {
      out.push({ role: 'system', content: String(opts.systemPrompt) });
    }
    for (const m of messages || []) {
      const content = String(m.content || m.text || '').trim();
      if (!content) continue;
      out.push({
        role: m.role || (m.speaker === 'ai' ? 'assistant' : 'user'),
        content,
      });
    }
    return out;
  }

  #buildBody(messages, opts = {}) {
    const model = opts.model || this.model || DEFAULT_MODEL;
    const isFlagshipReasoning = /^sarvam-105b$/i.test(model);
    const body = {
      model,
      messages: this.#buildMessages(messages, opts),
      temperature: opts.temperature ?? this.defaultTemperature,
    };

    // Flagship sarvam-105b consumes hidden reasoning tokens out of max_tokens;
    // sarvam-105b-conversations emits 0 reasoning tokens. Ensure safe headroom.
    const requestedMax = Number(opts.maxTokens);
    if (Number.isFinite(requestedMax) && requestedMax > 0) {
      body.max_tokens = isFlagshipReasoning ? Math.max(600, Math.floor(requestedMax)) : Math.max(120, Math.floor(requestedMax));
    } else if (isFlagshipReasoning) {
      body.max_tokens = 1024;
    }

    if (isFlagshipReasoning) {
      body.reasoning_effort = opts.reasoningEffort || 'low';
    }
    if (typeof opts.topP === 'number') body.top_p = Math.min(1, Math.max(0, opts.topP));
    if (typeof opts.frequencyPenalty === 'number') body.frequency_penalty = Math.min(2, Math.max(-2, opts.frequencyPenalty));
    if (typeof opts.presencePenalty === 'number') body.presence_penalty = Math.min(2, Math.max(-2, opts.presencePenalty));
    if (Array.isArray(opts.stop) && opts.stop.length > 0 && opts.stop.length <= 4) body.stop = opts.stop;
    if (opts.responseFormat) body.response_format = opts.responseFormat;
    if (typeof opts.seed === 'number') body.seed = opts.seed;

    return body;
  }

  async #fetchWithRetry(body, maxRetries = 1) {
    const apiKey = this.#assertKey();
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (res.ok || attempt >= maxRetries || !RETRYABLE_STATUSES.has(res.status)) return res;
      const waitMs = Math.min(300 * 2 ** attempt, 1500);
      console.warn(`[sarvam-llm] HTTP ${res.status}; retrying ${attempt + 1}/${maxRetries} in ${waitMs}ms`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  async generateResponse(messages, opts = {}) {
    const t0 = Date.now();
    const body = this.#buildBody(messages, opts);
    const maxRetries = Number.isFinite(opts.maxRetries) ? Math.max(0, Math.min(2, opts.maxRetries)) : 1;

    let res;
    try {
      res = await this.#fetchWithRetry(body, maxRetries);
    } catch (err) {
      throw new AppError(`Sarvam LLM network error: ${err.message}`, 502, 'SARVAM_LLM_NETWORK_ERROR');
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AppError(`Sarvam LLM error ${res.status}: ${errText}`, 502, 'SARVAM_LLM_ERROR');
    }

    const data = await res.json();
    const choice = data?.choices?.[0];
    const raw = String(choice?.message?.content || '').trim();
    const text = raw.replace(/[*_#]/g, '').trim();
    const latencyMs = Date.now() - t0;

    if (choice?.finish_reason === 'length') {
      console.warn(`[sarvam-llm] Completion hit max_tokens (${body.max_tokens}) using ${body.model}; reply may be truncated.`);
    }
    console.log(`[sarvam-llm] Generated reply in ${latencyMs}ms (${text.length} chars) using ${data?.model || body.model} [tokens=${data?.usage?.total_tokens ?? '?'}]`);

    return {
      text,
      latencyMs,
      finishReason: choice?.finish_reason || null,
      usage: data?.usage || {},
      model: data?.model || body.model,
    };
  }

  async *streamResponse(messages, opts = {}) {
    const body = this.#buildBody(messages, opts);
    body.stream = true;
    const maxRetries = Number.isFinite(opts.maxRetries) ? Math.max(0, Math.min(2, opts.maxRetries)) : 1;

    let res;
    try {
      res = await this.#fetchWithRetry(body, maxRetries);
    } catch (err) {
      throw new AppError(`Sarvam LLM stream network error: ${err.message}`, 502, 'SARVAM_LLM_NETWORK_ERROR');
    }

    if (!res.ok || !res.body) {
      const errText = res.body ? await res.text().catch(() => '') : '';
      throw new AppError(`Sarvam LLM stream error ${res.status}: ${errText}`, 502, 'SARVAM_LLM_ERROR');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let carry = '';
    let sawDelta = false;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        carry += decoder.decode(value, { stream: true });

        let sep;
        while ((sep = carry.indexOf('\n\n')) !== -1) {
          const frame = carry.slice(0, sep);
          carry = carry.slice(sep + 2);
          for (const line of frame.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload);
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (typeof delta === 'string' && delta.length) {
                sawDelta = true;
                yield delta;
              }
            } catch {
              // Skip partial/non-JSON SSE comments
            }
          }
        }
      }
    } finally {
      try { await reader.cancel(); } catch { /* already closed */ }
    }

    if (!sawDelta) {
      throw new AppError('Sarvam LLM returned an empty stream.', 502, 'SARVAM_LLM_EMPTY_STREAM');
    }
  }

  /**
   * Post-call report analysis uses Groq AI (per configured stack split).
   * Falls back to Sarvam LLM only if GROQ_API_KEY is not configured.
   */
  async analyzeCall(transcriptLines = [], employee = null) {
    if (process.env.GROQ_API_KEY) {
      const { GroqProvider } = require('./groq');
      return new GroqProvider().analyzeCall(transcriptLines, employee);
    }

    const rows = (transcriptLines || []).filter((l) => l && (l.text || typeof l === 'string'));
    const transcript = rows
      .map((l) => `${l.speaker === 'ai' ? (employee?.name || 'AI') : 'Customer'}: ${l.text || l}`)
      .join('\n');

    const res = await this.generateResponse(
      [{ role: 'user', content: `Call Transcript:\n${transcript}` }],
      {
        systemPrompt: 'Analyze this phone call transcript. Respond ONLY with valid JSON keys: summary, sentiment (positive|neutral|negative), intent, outcome (interested|not_interested|follow_up|callback|converted|dnd|wrong_number|no_answer|busy|failed), outcomeConfidence (0..1), outcomeReason, nextAction, objections (array of strings).',
        temperature: 0.1,
        maxTokens: 600,
        responseFormat: { type: 'json_object' },
      }
    );

    const { parseJsonLoose } = require('./groq');
    const parsed = parseJsonLoose(res.text);
    if (!parsed) {
      return {
        summary: 'Call completed. Transcript recorded.',
        sentiment: 'neutral',
        intent: 'general_enquiry',
        outcome: 'follow_up',
        outcomeConfidence: 0.6,
        outcomeReason: 'Fallback analysis',
        nextAction: 'Review transcript',
        objections: [],
        employee: employee?.name || null,
      };
    }

    return {
      summary: parsed.summary || 'Call finished',
      sentiment: parsed.sentiment || 'neutral',
      intent: parsed.intent || 'general_enquiry',
      outcome: parsed.outcome || 'follow_up',
      outcomeConfidence: typeof parsed.outcomeConfidence === 'number' ? parsed.outcomeConfidence : 0.7,
      outcomeReason: parsed.outcomeReason || null,
      nextAction: parsed.nextAction || 'Review call details',
      objections: Array.isArray(parsed.objections) ? parsed.objections : [],
      employee: employee?.name || null,
    };
  }

  async ping() {
    const t0 = Date.now();
    const key = this.apiKey || process.env.SARVAM_API_KEY || config.providers.sarvam.apiKey;
    if (!key) return { status: 'not_configured', latencyMs: 0, message: 'No API key set (SARVAM_API_KEY)' };
    try {
      const r = await this.generateResponse(
        [{ role: 'user', content: 'హాయ్' }],
        { systemPrompt: 'Reply in one short Telugu word.', maxTokens: 160, maxRetries: 0 }
      );
      return {
        status: r.text ? 'connected' : 'error',
        latencyMs: Date.now() - t0,
        model: r.model || this.model,
        ...(r.text ? {} : { message: 'Empty response from Sarvam LLM' }),
      };
    } catch (err) {
      return { status: 'error', latencyMs: Date.now() - t0, model: this.model, message: err.message };
    }
  }
}

module.exports = { SarvamLLMProvider };
