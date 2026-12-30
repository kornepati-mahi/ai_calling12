/**
 * Telugu TTS Text Normalizer
 *
 * Converts digits, currency, k/L/Cr shorthand, ranges, percentages, times,
 * phone numbers, and common abbreviations into grammatically natural spoken
 * Telugu words BEFORE sending text to TTS (Cartesia / Sarvam).
 *
 * Example:
 *   "30 40K బడ్జెట్"      -> "ముప్పై నుంచి నలభై వేల బడ్జెట్"
 *   "30 to 40k"           -> "ముప్పై నుంచి నలభై వేలు"
 *   "₹2,500"              -> "రెండు వేల ఐదు వందల రూపాయలు"
 *   "10:30 AM"            -> "ఉదయం పదిన్నర"
 *   "50% discount"        -> "యాభై శాతం discount"
 *   "2BHK flat"           -> "టు బి హెచ్ కె flat"
 *   "మొబైల్ 9876543210"   -> "మొబైల్ తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు, నాలుగు మూడు రెండు ఒకటి సున్నా"
 *
 * Without this, Cartesia Sonic reads "30 40K" digit-by-digit as
 * "మూడు సున్నా నాలుగు సున్నా కే".
 */

const ONES = [
  'సున్నా',
  'ఒకటి',
  'రెండు',
  'మూడు',
  'నాలుగు',
  'ఐదు',
  'ఆరు',
  'ఏడు',
  'ఎనిమిది',
  'తొమ్మిది',
  'పది',
  'పదకొండు',
  'పన్నెండు',
  'పదమూడు',
  'పద్నాలుగు',
  'పదిహేను',
  'పదహారు',
  'పదిహేడు',
  'పద్దెనిమిది',
  'పంతొమ్మిది',
];

const TENS = [
  '',
  'పది',
  'ఇరవై',
  'ముప్పై',
  'నలభై',
  'యాభై',
  'అరవై',
  'డెబ్బై',
  'ఎనభై',
  'తొంబై',
];

// Attributive forms used before counters like వేలు/వందలు/లక్షలు/రూపాయలు/గంటలు
function under100(n) {
  const num = Math.floor(Number(n));
  if (num < 0) return `మైనస్ ${under100(-num)}`;
  if (num < 20) return ONES[num];
  const t = Math.floor(num / 10);
  const r = num % 10;
  return r === 0 ? TENS[t] : `${TENS[t]} ${ONES[r]}`;
}

function under100Attr(n) {
  if (n === 1) return 'ఒక';
  return under100(n);
}

/**
 * Convert a non-negative integer using the Indian numbering system
 * (crore, lakh, thousand, hundred) into natural spoken Telugu.
 * @param {number} n
 * @param {boolean} attributive - true when followed by a noun (e.g. వేల రూపాయలు vs వేలు)
 */
function numberToTelugu(n, attributive = false) {
  const num = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(num)) return String(n);
  if (num === 0) return ONES[0];
  if (num < 100) return attributive && num === 1 ? 'ఒక' : under100(num);

  const parts = [];
  let rem = num;

  if (rem >= 10000000) {
    const cr = Math.floor(rem / 10000000);
    rem %= 10000000;
    if (rem === 0 && !attributive) {
      parts.push(cr === 1 ? 'ఒక కోటి' : `${numberToTelugu(cr, true)} కోట్లు`);
    } else {
      parts.push(cr === 1 ? 'ఒక కోటి' : `${numberToTelugu(cr, true)} కోట్ల`);
    }
  }

  if (rem >= 100000) {
    const lk = Math.floor(rem / 100000);
    rem %= 100000;
    if (rem === 0 && !attributive) {
      parts.push(lk === 1 ? 'ఒక లక్ష' : `${numberToTelugu(lk, true)} లక్షలు`);
    } else {
      parts.push(lk === 1 ? 'ఒక లక్ష' : `${numberToTelugu(lk, true)} లక్షల`);
    }
  }

  if (rem >= 1000) {
    const th = Math.floor(rem / 1000);
    rem %= 1000;
    if (rem === 0 && !attributive) {
      parts.push(th === 1 ? 'వెయ్యి' : `${numberToTelugu(th, true)} వేలు`);
    } else {
      parts.push(th === 1 ? 'వెయ్యి' : `${numberToTelugu(th, true)} వేల`);
    }
  }

  if (rem >= 100) {
    const h = Math.floor(rem / 100);
    rem %= 100;
    if (rem === 0 && !attributive) {
      parts.push(h === 1 ? 'వంద' : `${under100Attr(h)} వందలు`);
    } else {
      parts.push(h === 1 ? 'వంద' : `${under100Attr(h)} వందల`);
    }
  }

  if (rem > 0) {
    parts.push(attributive && rem === 1 ? 'ఒక' : under100(rem));
  }

  return parts.join(' ');
}

function digitsToTelugu(digits) {
  const list = String(digits || '').replace(/\D/g, '').split('').map((d) => ONES[Number(d)]);
  if (list.length === 10) {
    return `${list.slice(0, 5).join(' ')}, ${list.slice(5).join(' ')}`;
  }
  return list.join(' ');
}

function scaleUnitWord(rawUnit, attributive) {
  const u = String(rawUnit || '').toLowerCase().trim();
  if (/^(k|కే|thousand|thousands|వేలు|వేల)$/.test(u)) {
    return attributive ? 'వేల' : 'వేలు';
  }
  if (/^(l|lac|lacs|lakh|lakhs|లక్ష|లక్షలు|లక్షల)$/.test(u)) {
    return attributive ? 'లక్షల' : 'లక్షలు';
  }
  if (/^(cr|crs|crore|crores|కోటి|కోట్లు|కోట్ల)$/.test(u)) {
    return attributive ? 'కోట్ల' : 'కోట్లు';
  }
  return u;
}

// Nouns that trigger the attributive ending ("వేల", "లక్షల", "కోట్ల", "వందల")
const NOUN_FOLLOW_RE = /^\s*(బడ్జెట్|రూపాయలు|రూపాయల|రేంజ్|లోపు|ప్యాకేజ్|ఫీజు|ధర|ప్లాన్|ప్రైస్|వరకు|దాకా|మంది|మధ్య|budget|rupees|range|plan|price|fee|fees|package|only|per)/i;

function isFollowedByNoun(after) {
  return NOUN_FOLLOW_RE.test(after || '');
}

function timeToTelugu(hourStr, minStr, meridiemRaw) {
  let h = parseInt(hourStr, 10);
  const m = parseInt(minStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h > 23 || m > 59) return null;

  const mer = String(meridiemRaw || '').toLowerCase().replace(/\./g, '').trim() || (h >= 13 ? 'pm' : '');
  const h12 = h % 12 || 12;
  let prefix = '';
  if (mer === 'am') {
    prefix = h < 5 ? 'రాత్రి ' : 'ఉదయం ';
  } else if (mer === 'pm') {
    if (h12 === 12 || (h12 >= 1 && h12 <= 3)) prefix = 'మధ్యాహ్నం ';
    else if (h12 >= 4 && h12 <= 6) prefix = 'సాయంత్రం ';
    else prefix = 'రాత్రి ';
  }

  if (m === 0) {
    return `${prefix}${under100(h12)} గంటలు`;
  }
  if (m === 30) {
    const halfWords = {
      1: 'ఒంటిన్నర', 2: 'రెండున్నర', 3: 'మూడున్నర', 4: 'నాలుగున్నర',
      5: 'ఐదున్నర', 6: 'ఆరున్నర', 7: 'ఏడున్నర', 8: 'ఎనిమిదిన్నర',
      9: 'తొమ్మిదిన్నర', 10: 'పదిన్నర', 11: 'పదకొండున్నర', 12: 'పన్నెండున్నర',
    };
    return `${prefix}${halfWords[h12] || `${under100(h12)} ముప్పై`}`;
  }
  if (m === 15) {
    return `${prefix}${under100(h12)} గంటల పదిహేను నిమిషాలు`;
  }
  return `${prefix}${under100(h12)} ${under100(m)}`;
}

/**
 * Normalize a Telugu (or Tenglish) sentence into natural spoken Telugu words
 * so TTS engines never spell numbers digit-by-digit ("మూడు సున్నా నాలుగు సున్నా").
 */
function normalizeTeluguForSpeech(text, langCode = 'te-IN') {
  const lang = String(langCode || 'te').toLowerCase();
  if (!lang.startsWith('te') && !/[\u0C00-\u0C7F]/.test(String(text || ''))) {
    return String(text || '');
  }

  let out = String(text || '');
  if (!out.trim()) return out;

  // Clean stray markdown/symbols that break pacing
  out = out.replace(/[*_#`~•]/g, ' ').replace(/\s+/g, ' ').trim();

  // 1. Strip commas inside numeric literals ("30,000" -> "30000", "1,50,000" -> "150000")
  out = out.replace(/(\d),(?=\d{2,3}\b)/g, '$1');

  // 2. Time expressions ("10:30 AM", "5:30 PM", "11:00")
  out = out.replace(/\b(\d{1,2}):(\d{2})(?:\s*(a\.?m\.?|p\.?m\.?))?\b/gi, (match, h, m, mer) => {
    return timeToTelugu(h, m, mer) || match;
  });

  // 2b. Spoken Telugu period + 24-hour digit ("సాయంత్రం 17" -> "సాయంత్రం ఐదు", "మధ్యాహ్నం 14" -> "మధ్యాహ్నం రెండు")
  out = out.replace(/(ఉదయం|మధ్యాహ్నం|సాయంత్రం|రాత్రి)\s*(1[3-9]|2[0-3])(?=$|[\s.,!?;:కి|కు])/gi, (_m, period, hStr) => {
    const h = parseInt(hStr, 10);
    const h12 = h % 12 || 12;
    const adjPeriod = h >= 12 && h < 16 ? 'మధ్యాహ్నం' : h >= 16 && h < 19 ? 'సాయంత్రం' : h >= 19 ? 'రాత్రి' : period;
    return `${adjPeriod} ${h12 === 1 ? 'ఒంటి' : under100(h12)}`;
  });

  // 3. Phone numbers (+91 followed by 10 digits or bare 10-digit mobile numbers)
  out = out.replace(/\+91[\s-]?([6-9]\d{9})\b/g, (_m, digits) => digitsToTelugu(digits));
  out = out.replace(/\b([6-9]\d{9})\b/g, (_m, digits) => digitsToTelugu(digits));

  // 4. Shorthand scale ranges: "30-40k", "30 to 40k", "30 టు 40 కే", "30 40K", "5-10L", "30k-40k"
  const rangeScaleRe = /(\d+(?:\.\d+)?)\s*(?:k|కే|l|lakh|lakhs|lac|cr|crore)?\s*(?:[-–—/,]|to|టు|నుంచి|నుండి|\s)\s*(\d+(?:\.\d+)?)\s*(k|కే|thousand|thousands|l|lac|lacs|lakh|lakhs|cr|crs|crore|crores|వేలు|వేల|లక్షలు|లక్షల|లక్ష|కోట్లు|కోట్ల)(?=$|[\s.,!?;:)\]])/gi;
  out = out.replace(rangeScaleRe, (match, a, b, unit, offset, full) => {
    const after = full.slice(offset + match.length);
    const attr = isFollowedByNoun(after);
    const wA = a.includes('.') ? a.split('.').map((p) => numberToTelugu(p)).join(' పాయింట్ ') : numberToTelugu(a, true);
    const wB = b.includes('.') ? b.split('.').map((p) => numberToTelugu(p)).join(' పాయింట్ ') : numberToTelugu(b, true);
    const uWord = scaleUnitWord(unit, attr);
    return `${wA} నుంచి ${wB} ${uWord}`;
  });

  // 5. Currency with digits: "₹30000", "Rs. 2500", "INR 5000"
  out = out.replace(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)/gi, (_m, num) => {
    if (num.includes('.')) {
      const [intPart, decPart] = num.split('.');
      return `${numberToTelugu(intPart, true)} పాయింట్ ${digitsToTelugu(decPart)} రూపాయలు`;
    }
    const n = Number(num);
    if (n === 1) return 'ఒక రూపాయి';
    return `${numberToTelugu(n, true)} రూపాయలు`;
  });

  // 6. Single scaled number: "30k", "40K", "5L", "10 lakhs", "2 crores", "40 కే"
  out = out.replace(/(\d+(?:\.\d+)?)\s*(k|కే|thousand|thousands|l|lac|lacs|lakh|lakhs|cr|crs|crore|crores)(?=$|[\s.,!?;:)\]])/gi, (match, num, unit, offset, full) => {
    const after = full.slice(offset + match.length);
    const attr = isFollowedByNoun(after);
    const uWord = scaleUnitWord(unit, attr);
    if (num.includes('.')) {
      const [intPart, decPart] = num.split('.');
      return `${numberToTelugu(intPart, true)} పాయింట్ ${digitsToTelugu(decPart)} ${uWord}`;
    }
    return `${numberToTelugu(num, true)} ${uWord}`;
  });

  // 7. Percentages: "50%", "18.5%"
  out = out.replace(/(\d+(?:\.\d+)?)\s*%/g, (_m, num) => {
    if (num.includes('.')) {
      const [intPart, decPart] = num.split('.');
      return `${numberToTelugu(intPart)} పాయింట్ ${digitsToTelugu(decPart)} శాతం`;
    }
    return `${numberToTelugu(num)} శాతం`;
  });

  // 8. Real-estate BHK shorthand: "2BHK", "3 BHK"
  out = out.replace(/\b(\d)\s*bhk\b/gi, (_m, d) => {
    const eng = { 1: 'వన్', 2: 'టు', 3: 'త్రీ', 4: 'ఫోర్', 5: 'ఫైవ్' };
    return `${eng[d] || numberToTelugu(d)} బి హెచ్ కె`;
  });

  // 9. Plain numeric ranges: "2-3", "10 to 15", "30 టు 40"
  out = out.replace(/\b(\d+)\s*(?:[-–—]|to|టు)\s*(\d+)\b/gi, (_m, a, b) => {
    return `${numberToTelugu(a)} నుంచి ${numberToTelugu(b)}`;
  });

  // 10. Remaining numbers with decimals or integers (keep small ordinal-safe)
  out = out.replace(/\b(\d+)\.(\d+)\b/g, (_m, a, b) => `${numberToTelugu(a)} పాయింట్ ${digitsToTelugu(b)}`);
  out = out.replace(/\b(\d+)\b/g, (match, num, offset, full) => {
    const after = full.slice(offset + match.length);
    const n = Number(num);
    if (num.length >= 6 && !isFollowedByNoun(after)) {
      return digitsToTelugu(num);
    }
    return numberToTelugu(n, isFollowedByNoun(after));
  });

  // 11. Common brand/acronym pronunciations in Telugu calls
  out = out
    .replace(/\bB\.?\s*Tech\b/gi, 'బీ టెక్')
    .replace(/\bM\.?\s*Tech\b/gi, 'ఎమ్ టెక్')
    .replace(/\bSUV\b/g, 'ఎస్ యూ వీ')
    .replace(/\bLLM\b/g, 'ఎల్ ఎల్ ఎమ్')
    .replace(/\bWhatsApp\b/gi, 'వాట్సాప్')
    .replace(/\bVone\b/gi, 'వన్')
    .replace(/\bCRM\b/g, 'సి ఆర్ ఎమ్')
    .replace(/\bAI\b/g, 'ఏ ఐ')
    .replace(/\bGST\b/g, 'జి ఎస్ టి')
    .replace(/\bEMI\b/g, 'ఈ ఎమ్ ఐ')
    .replace(/\bB2B\b/gi, 'బి టు బి')
    .replace(/\bAPI\b/g, 'ఏ పి ఐ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}

// Guard against LLM hallucinations of 24-hour Telugu clock hours such as
// "ఉదయం పదిహేనుకి, పద్నాలుగుకి, లేక సాయంత్రం పద్నాలుగు?" (15 / 14 o'clock).
const IMPOSSIBLE_TELUGU_HOUR_RE = /(?:ఉదయం|మధ్యాహ్నం|సాయంత్రం|రాత్రి|గంట|కలవాలి|డెమో|టైమ్|మీటింగ్).*(?:పదమూడు|పద్నాలుగు|పదిహేను|పదహారు|పదిహేడు|పద్దెనిమిది|పంతొమ్మిది|ఇరవై)|(?:పదమూడు|పద్నాలుగు|పదిహేను|పదహారు|పదిహేడు|పద్దెనిమిది|పంతొమ్మిది)(?:కి|కు)?\s*(?:,|లేక|గంట|గంటల)/i;

function fixInvalidTeluguTimes(reply, userText = '', fullMessages = []) {
  if (!reply || !IMPOSSIBLE_TELUGU_HOUR_RE.test(reply)) return reply;
  const ctx = `${userText} ${(fullMessages.slice(-3).map((m) => m.content || '').join(' '))}`;
  const hasTomorrow = /రేపు|tomorrow/i.test(ctx);
  const day = hasTomorrow ? 'రేపు ' : '';
  if (/సాయంత్రం|evening/i.test(ctx)) {
    return `సరే అండి, ${day}సాయంత్రం ఐదు గంటలకా లేక ఆరు గంటలకా మీకు కన్వీనియంట్?`;
  }
  if (/ఉదయం|morning/i.test(ctx)) {
    return `సరే అండి, ${day}ఉదయం పది గంటలకా లేక పదకొండు గంటలకా మీకు కన్వీనియంట్?`;
  }
  if (/మధ్యాహ్నం|afternoon/i.test(ctx)) {
    return `సరే అండి, ${day}మధ్యాహ్నం రెండు గంటలకా లేక మూడు గంటలకా మీకు కన్వీనియంట్?`;
  }
  return `సరే అండి, రేపు సాయంత్రం ఐదు గంటలకా లేక శనివారం ఉదయం పదకొండు గంటలకా మీకు కన్వీనియంట్?`;
}

module.exports = {
  normalizeTeluguForSpeech,
  fixInvalidTeluguTimes,
  numberToTelugu,
  digitsToTelugu,
};
