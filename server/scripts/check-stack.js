#!/usr/bin/env node
/**
 * Readiness check for the 4-provider Telugu AI calling stack:
 *   1. Sarvam AI (Telugu STT & language processing + TTS fallback)
 *   2. Groq API (Fast LLM responses & conversation intelligence)
 *   3. Cartesia (Natural Telugu TTS + Telugu voice availability check)
 *   4. VoBiz (Telephony API access + balance + Indian +91 number availability)
 *
 * Prints status and diagnostics only — never prints API keys or secrets.
 */

const config = require('../src/config/env');
const { SarvamProvider } = require('../src/providers/voice/sarvam');
const { SarvamLLMProvider } = require('../src/providers/ai/sarvam');
const { GroqProvider } = require('../src/providers/ai/groq');
const { CartesiaProvider } = require('../src/providers/voice/cartesia');
const { VoBizProvider } = require('../src/providers/telephony/vobiz');

async function checkSarvam() {
  const result = {
    provider: 'Sarvam AI (STT + Live Telugu LLM + NLP + TTS fallback)',
    configured: Boolean(config.providers.sarvam.apiKey),
    sttModel: config.providers.sarvam.sttModel,
    llmModel: config.providers.sarvam.llmModel,
    ttsModel: config.providers.sarvam.model,
    status: 'not_configured',
  };
  if (!result.configured) return result;

  const sarvam = new SarvamProvider();
  const sarvamLlm = new SarvamLLMProvider();
  const [ping, llmPing] = await Promise.all([sarvam.ping(), sarvamLlm.ping()]);
  const ok = ping.status === 'connected' && llmPing.status === 'connected';
  return {
    ...result,
    status: ok ? 'connected' : 'error',
    latencyMs: ping.latencyMs,
    llmStatus: llmPing.status,
    llmLatencyMs: llmPing.latencyMs,
    detectedLanguage: ping.detectedLanguage || null,
    detectedScript: ping.detectedScript || null,
    ...(ping.message ? { error: ping.message } : {}),
    ...(llmPing.message ? { llmError: llmPing.message } : {}),
  };
}

async function checkGroq() {
  const apiKey = process.env.GROQ_API_KEY || '';
  const result = {
    provider: 'Groq API (Post-call report analysis & Whisper fallback)',
    configured: Boolean(apiKey),
    primaryModel: process.env.GROQ_MODEL || config.providers.llm.model,
    fallbackModel: process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b',
    geminiFallbackEnabled: Boolean(config.providers.llm.allowGeminiFallback),
    status: 'not_configured',
  };
  if (!result.configured) return result;

  const groq = new GroqProvider();
  groq.apiKey = apiKey;
  const ping = await groq.ping();
  if (ping.status !== 'connected') {
    return { ...result, status: ping.status, latencyMs: ping.latencyMs, error: ping.message };
  }

  let primaryAvailable = null;
  let fallbackAvailable = null;
  try {
    const models = await groq.listModels();
    const ids = new Set(models.map((m) => m.id));
    primaryAvailable = ids.has(groq.model);
    fallbackAvailable = ids.has(groq.fallbackModel);
  } catch {
    // Model listing already covered by ping; keep availability null on race failure.
  }

  return {
    ...result,
    status: 'connected',
    latencyMs: ping.latencyMs,
    activePrimaryModel: groq.model,
    activeFallbackModel: groq.fallbackModel,
    primaryAvailable,
    fallbackAvailable,
    modelCount: ping.modelCount,
  };
}

async function checkCartesia() {
  const configuredVoiceId = config.providers.cartesia.voiceId || null;
  const result = {
    provider: 'Cartesia (Natural Telugu TTS)',
    configured: Boolean(config.providers.cartesia.apiKey),
    model: config.providers.cartesia.model,
    configuredVoiceId,
    status: 'not_configured',
  };
  if (!result.configured) return result;

  const cartesia = new CartesiaProvider();
  const ping = await cartesia.ping();
  if (ping.status !== 'connected') {
    return { ...result, status: ping.status, latencyMs: ping.latencyMs, error: ping.message };
  }

  let teluguVoices = [];
  let allVoicesCount = 0;
  let configuredVoiceFound = false;
  try {
    const all = await cartesia.getVoices({ limit: 100 });
    allVoicesCount = all.length;
    teluguVoices = all.filter((v) => v && v.language_code === 'te');
    configuredVoiceFound = configuredVoiceId ? all.some((v) => v.id === configuredVoiceId) : false;
  } catch (err) {
    return { ...result, status: 'error', latencyMs: ping.latencyMs, error: err.message };
  }

  return {
    ...result,
    status: 'connected',
    latencyMs: ping.latencyMs,
    apiVersion: ping.apiVersion,
    allVoicesChecked: allVoicesCount,
    teluguVoicesCount: teluguVoices.length,
    teluguVoicesSample: teluguVoices.slice(0, 5).map((v) => ({ id: v.id, name: v.name, gender: v.gender })),
    configuredVoiceFound,
    fallbackToSarvamAvailable: Boolean(config.providers.sarvam.apiKey),
  };
}

async function checkVoBiz() {
  const configured = Boolean(config.providers.vobiz.authId && config.providers.vobiz.authToken);
  const result = {
    provider: 'VoBiz (Inbound / outbound India telephony)',
    configured,
    telephonyDefault: config.telephonyProvider,
    baseUrl: config.providers.vobiz.baseUrl,
    status: 'not_configured',
  };
  if (!configured) return result;

  const vobiz = new VoBizProvider();
  const ping = await vobiz.ping();
  if (ping.status !== 'connected') {
    return { ...result, status: ping.status, latencyMs: ping.latencyMs, error: ping.message };
  }

  const [balanceInfo, numbers] = await Promise.all([
    vobiz.getBalance().catch((err) => ({ balanceError: err.message })),
    vobiz.listPhoneNumbers({ perPage: 50 }).catch(() => []),
  ]);

  const indianNumbers = numbers.filter((n) => typeof n.number === 'string' && n.number.startsWith('+91'));
  return {
    ...result,
    status: 'connected',
    latencyMs: ping.latencyMs,
    isTrial: balanceInfo?.isTrial ?? null,
    postpaid: balanceInfo?.postpaid ?? null,
    currency: balanceInfo?.currency || null,
    balance: balanceInfo?.balance ?? null,
    availableBalance: balanceInfo?.availableBalance ?? null,
    ...(balanceInfo?.balanceError ? { balanceError: balanceInfo.balanceError } : {}),
    cpsLimit: ping.cpsLimit ?? balanceInfo?.cpsLimit ?? null,
    concurrentCallsLimit: ping.concurrentCallsLimit ?? balanceInfo?.concurrentCallsLimit ?? null,
    totalNumbers: numbers.length,
    indianNumbersCount: indianNumbers.length,
    indianNumbersSample: indianNumbers.slice(0, 5).map((n) => ({
      number: n.number,
      region: n.region,
      status: n.status,
      voiceEnabled: n.voice_enabled,
    })),
  };
}

async function main() {
  console.log('Checking 4-provider Telugu AI calling stack...\n');
  const results = await Promise.all([
    checkSarvam(),
    checkGroq(),
    checkCartesia(),
    checkVoBiz(),
  ]);

  let hasFailure = false;
  for (const r of results) {
    const ok = r.status === 'connected';
    if (!ok) hasFailure = true;
    const icon = ok ? 'OK' : (r.status === 'not_configured' ? 'MISSING' : 'ERROR');
    console.log(`[${icon}] ${r.provider}`);
    console.log(JSON.stringify(r, null, 2));
    console.log('');
  }

  process.exit(hasFailure ? 1 : 0);
}

main().catch((err) => {
  console.error('Stack check failed:', err.message);
  process.exit(1);
});
