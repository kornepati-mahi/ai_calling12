const { getAIProvider } = require('../providers');

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE = 200;
const DEFAULT_TIMEOUT_MS = 1800;

const cache = new Map();

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { ts: Date.now(), value });
}

function stripHtml(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Decide whether a live caller utterance needs an internet lookup.
 * Skips greetings, short acknowledgements, scheduling replies, and pure
 * private-company questions (e.g. "your fee", "your office address") so
 * callers never receive a competitor's fee or slow latency on "ok"/"hello".
 */
function shouldSearchWeb(userText, knowledge = null) {
  const t = String(userText || '').trim();
  if (!t || t.length < 8) return false;
  const low = t.toLowerCase();

  // Never search on bare greetings, acknowledgements, or farewells
  if (/^(hi|hello|hey|ok|okay|yes|no|sure|bye|thanks|thank you|హలో|హాయ్|ఓకే|సరే|అవును|అవునండి|లేదు|చెప్పండి|బాయ్|థాంక్యూ|థాంక్స్|ధన్యవాదాలు)[\s.,!?]*$/i.test(t)) {
    return false;
  }

  // Skip pure time/scheduling responses ("రేపు సాయంత్రం", "tomorrow 5pm")
  if (/^(రేపు|ఎల్లుండి|సోమవారం|మంగళవారం|బుధవారం|గురువారం|శుక్రవారం|శనివారం|ఆదివారం|ఉదయం|మధ్యాహ్నం|సాయంత్రం|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|\s|అండి|గంటలకు|కి)+[.,!?]*$/i.test(t)) {
    return false;
  }

  // Skip if caller is asking specifically about OUR private fee/address/offer (FAQs or don't-know handles that)
  const isPrivateCompanyQ = /\b(your fee|your price|your address|your timing|your discount|your office|your branch)\b/i.test(low)
    || /(మీ\s*ఫీజు|మీ\s*ధర|మీ\s*అడ్రస్|మీ\s*ఆఫీస్|మీ\s*టైమింగ్|మీ\s*బ్రాంచ్|మీ\s*డిస్కౌంట్|మీ\s*దగ్గర\s*(?:ఫీజు|ధర|డిస్కౌంట్|ఆఫర్))/.test(t);
  if (isPrivateCompanyQ) return false;

  // Must look like a genuine topic/factual/comparison/market question
  const isQuestion = t.includes('?')
    || /(ఏంటి|ఏమిటి|ఎలా|ఎంత|ఎక్కడ|ఎవరు|ఎప్పుడు|తేడా|అంటే\s*ఏంటి|సాలరీ|జీతం|ఉద్యోగాలు|జాబ్స్|స్కోప్|మార్కెట్|సగటు|కనీస|ధర\s*ఎంత|వస్తుందా|ఉంటుందా|మంచిదా|అవసరమా|ఫ్యూచర్|సబ్జెక్ట్స్|సిలబస్|అర్హత)/.test(t)
    || /\b(what|how|why|which|when|where|who|difference|compare|vs|salary|jobs|career|scope|average|minimum|market|meaning|explain|benefits|pros|cons|cost|price|emi|mileage|features|eligibility|duration|syllabus)\b/i.test(low);

  if (!isQuestion) return false;

  // Skip if closely covered by an existing FAQ question already in prompt
  const faqs = knowledge?.faqs || [];
  if (faqs.length) {
    const tokens = low.replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w.length >= 3);
    if (tokens.length >= 2) {
      const covered = faqs.some((f) => {
        const fq = String(f?.question || '').toLowerCase();
        const hits = tokens.filter((w) => fq.includes(w)).length;
        return hits / tokens.length >= 0.7;
      });
      if (covered) return false;
    }
  }

  return true;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convert a Telugu/mixed caller question into a short, crisp 3-6 word English
 * search query using Sarvam conversations (~180ms) so search APIs hit accurately.
 */
async function buildEnglishSearchQuery(question, topic = '') {
  const hasIndic = /[\u0C00-\u0C7F\u0900-\u097F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F]/.test(question);
  if (!hasIndic && !topic) {
    return String(question || '').replace(/[?.,!]+/g, ' ').replace(/\b(what is|what are|meaning of|tell me about)\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  try {
    const ai = getAIProvider('sarvam');
    const r = await ai.generateResponse(
      [{ role: 'user', content: `Domain Topic: ${topic || 'general'}\nCaller Question: ${question}` }],
      {
        systemPrompt: 'Output ONLY 2 to 4 crisp English keywords for the exact concept asked by the caller, using the Domain Topic only to disambiguate homonyms (e.g. "Python" in a coding course -> "Python programming language"; "hatchback vs SUV" -> "hatchback vs SUV"). Do NOT append extra words like course/basics/dealership/India unless explicitly asked. Return ONLY the 2-4 words.',
        temperature: 0,
        maxTokens: 30,
        maxRetries: 0,
      }
    );
    const cleaned = String(r.text || '').replace(/["'\n?.,!]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ');
    if (cleaned && cleaned.length >= 3) return cleaned.slice(0, 80);
  } catch {
    // Fall back to raw question if query translation fails
  }
  return String(question || '').trim().slice(0, 80);
}

async function searchTavily(query, timeoutMs) {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return null;
  const data = await fetchJsonWithTimeout('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey, query, max_results: 3, search_depth: 'basic', include_answer: true }),
  }, timeoutMs);
  if (!data) return null;
  const parts = [];
  if (data.answer) parts.push(String(data.answer).trim());
  for (const r of (data.results || []).slice(0, 2)) {
    if (r?.content) parts.push(`${r.title ? `${r.title}: ` : ''}${stripHtml(r.content).slice(0, 180)}`);
  }
  return parts.length ? { source: 'tavily', summary: parts.join(' | ').slice(0, 500) } : null;
}

async function searchSerper(query, timeoutMs) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) return null;
  const data = await fetchJsonWithTimeout('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: query, gl: 'in', num: 3 }),
  }, timeoutMs);
  if (!data) return null;
  const parts = [];
  if (data.answerBox?.answer) parts.push(stripHtml(data.answerBox.answer));
  else if (data.answerBox?.snippet) parts.push(stripHtml(data.answerBox.snippet));
  for (const r of (data.organic || []).slice(0, 2)) {
    if (r?.snippet) parts.push(`${r.title ? `${r.title}: ` : ''}${stripHtml(r.snippet).slice(0, 180)}`);
  }
  return parts.length ? { source: 'serper', summary: parts.join(' | ').slice(0, 500) } : null;
}

async function searchBrave(query, timeoutMs) {
  const apiKey = process.env.BRAVE_API_KEY;
  if (!apiKey) return null;
  const data = await fetchJsonWithTimeout(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=3&country=IN`,
    { headers: { 'X-Subscription-Token': apiKey, Accept: 'application/json' } },
    timeoutMs
  );
  const results = data?.web?.results || [];
  if (!results.length) return null;
  const summary = results.slice(0, 2).map((r) => `${r.title ? `${r.title}: ` : ''}${stripHtml(r.description).slice(0, 180)}`).join(' | ');
  return summary ? { source: 'brave', summary: summary.slice(0, 500) } : null;
}

async function searchDuckDuckGo(query, timeoutMs) {
  const data = await fetchJsonWithTimeout(
    `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
    { headers: { 'User-Agent': 'VoneAICalling/1.0' } },
    timeoutMs
  );
  if (!data) return null;
  const abstract = stripHtml(data.AbstractText || data.Answer || '');
  if (abstract) return { source: 'duckduckgo', summary: `${data.Heading ? `${data.Heading}: ` : ''}${abstract}`.slice(0, 480) };
  const rel = (data.RelatedTopics || []).find((t) => t?.Text)?.Text;
  if (rel) return { source: 'duckduckgo', summary: stripHtml(rel).slice(0, 400) };
  return null;
}

async function searchWikipedia(query, timeoutMs, lang = 'en') {
  const host = lang === 'te' ? 'te.wikipedia.org' : 'en.wikipedia.org';
  const searchData = await fetchJsonWithTimeout(
    `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=2&format=json`,
    { headers: { 'User-Agent': 'VoneAICalling/1.0' } },
    timeoutMs
  );
  const top = searchData?.query?.search?.[0];
  if (!top?.title) return null;

  // Fetch clean lead paragraph extract from REST summary endpoint
  const summaryData = await fetchJsonWithTimeout(
    `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(top.title.replace(/\s+/g, '_'))}`,
    { headers: { 'User-Agent': 'VoneAICalling/1.0' } },
    Math.max(800, Math.floor(timeoutMs * 0.7))
  );
  const extract = stripHtml(summaryData?.extract || top.snippet || '');
  if (!extract) return null;
  return { source: `${lang}-wikipedia`, title: top.title, summary: `${top.title}: ${extract}`.slice(0, 480) };
}

/**
 * Perform a fast, timeout-bounded live internet lookup for a caller's
 * topic-related question. Prefers Tavily / Serper / Brave when API keys are
 * configured; falls back cleanly to zero-key DuckDuckGo Instant Answer +
 * Wikipedia REST summary APIs so real-time lookups work out of the box.
 */
async function searchTopicContext(question, { topic = '', timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const raw = String(question || '').trim();
  if (!raw) return null;

  const query = await buildEnglishSearchQuery(raw, topic);
  const cacheKey = `${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached || null;

  // 1. Try keyed full web search providers first (gives live pricing/news too)
  let result = await searchTavily(query, timeoutMs)
    || await searchSerper(query, timeoutMs)
    || await searchBrave(query, timeoutMs);

  // 2. Zero-key official JSON APIs in parallel (works out of the box)
  if (!result) {
    const [ddgRes, wikiRes] = await Promise.allSettled([
      searchDuckDuckGo(query, timeoutMs),
      searchWikipedia(query, timeoutMs, 'en'),
    ]);
    const ddg = ddgRes.status === 'fulfilled' ? ddgRes.value : null;
    const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : null;
    if (ddg && wiki) {
      result = { source: `${ddg.source}+${wiki.source}`, summary: `${ddg.summary} | ${wiki.summary}`.slice(0, 520) };
    } else {
      result = ddg || wiki || null;
    }
  }

  setCached(cacheKey, result || false);
  if (result) {
    console.log(`[webSearch] Live lookup (${result.source}) for "${query}" -> ${result.summary.length} chars`);
  }
  return result;
}

module.exports = {
  shouldSearchWeb,
  searchTopicContext,
  buildEnglishSearchQuery,
};
