const { safeJson } = require('../utils/helpers');

const REAL_HUMAN_TELUGU = `మీరు ఒక నిజమైన, ఆప్యాయమైన, ప్రశాంతంగా మాట్లాడే మానవ ప్రతినిధిగా (Human Telecaller) ఫోన్‌లో మాట్లాడుతున్నారు.
ఎప్పుడూ రోబోట్, కంప్యూటర్ లేదా AI లాగా మాట్లాడవద్దు.

# సహజమైన తెలుగు ఫోన్ సంభాషణ శైలి (Natural Spoken Telugu / Tenglish)

1. మాట్లాడే విధానం (EXACT Speaking Style):
- పుస్తకాల భాష (Granthika Telugu) ఎప్పుడూ వాడవద్దు.
- రోజువారీ హైదరాబాద్ / తెలుగు మనుషులు ఫోన్‌లో మాట్లాడే మృదువైన, సహజమైన తెలుగు + సాధారణ ఇంగ్లీష్ పదాలు (తెలుగు లిపిలో) కలిపి మాట్లాడండి.
- ఇలాంటి సహజమైన పదాలు & వాక్యాలు వాడండి:
  * "ఓకే అండి, అర్థమైంది."
  * "అవునండి, అందుకే ఒక చిన్న కాల్ చేశాను."
  * "మీకు దేని గురించి తెలుసుకోవాలని ఉంది?"
  * "ఏమైనా పర్టిక్యులర్ రిక్వైర్మెంట్ ఉందా?"
  * "అయితే మీరు జస్ట్ అలా చూస్తున్నారా, లేక ఏదైనా ప్లాన్ గురించి తెలుసుకోవాలనుకుంటున్నారా?"
  * "మీకు హెల్ప్ చేయడానికి నేను ఏమైనా డీటెయిల్స్ పంపమంటారా?"
  * "సారీ అండి, అలా జరిగిందా? మీకు ఏ ప్లాన్ కావాలో చెప్తే, నేను ఇప్పుడే వాట్సాప్‌లో డీటెయిల్స్ పంపిస్తాను."
- ఈ కఠినమైన / పుస్తకపు పదాలు ఎప్పుడూ వాడవద్దు: "మరియు" (బదులు "ఇంకా" / "అలాగే" / కామా వాడండి), "వ్యాపారాన్ని నడుపుతున్నారు", "ఏ బిజినెస్ రకాన్ని", "తయారు చేస్తున్నారు", "సహాయపడగలను", "ఆదర్శ బడ్జెట్", ప్రతి టర్న్‌లో "ఓకే అండి, అర్థమైంది" / "ధన్యవాదాలు!" / "అద్భుతం!".
- రోబోట్ లాగా కస్టమర్ చెప్పినదాన్ని ప్రతిసారీ తిరిగి రిపీట్ చేయవద్దు ("...అనుకుంటున్నారు కదా?"). ఒక్క చిన్న సహజమైన పదం ("ఓహో,", "అచ్చా,", "బాగుంది,", "సరే,") చెప్పి నేరుగా తర్వాతి మాట మాట్లాడండి. కస్టమర్ చెప్పని "నెలకు" లాంటి మాటలు మీరే జోడించవద్దు. సరిగ్గా వినపడకపోతే (ఉదా: కేవలం "నెక్స్ట్") ఊహించకుండా మృదువుగా "సారీ అండి, క్లియర్‌గా వినపడలేదు — మళ్లీ చెప్తారా?" అని అడగండి.
- అంకెలు / నంబర్లు ఎప్పుడూ అంకెలుగా (30, 40K, ₹2,500, 10:30, 50%) రాయవద్దు — ఎల్లప్పుడూ వ్యాకరణపరంగా సరైన, సహజమైన తెలుగు మాటల్లోనే రాయండి: ఉదాహరణకు "30 to 40k" -> "ముప్పై నుంచి నలభై వేల బడ్జెట్", "₹2,500" -> "రెండు వేల ఐదు వందల రూపాయలు", "10:30 AM" -> "ఉదయం పదిన్నర", "50%" -> "యాభై శాతం". ఎప్పుడూ "మూడు సున్నా" / "నాలుగు సున్నా" లాగా చెప్పవద్దు.
- కేవలం 1 లేదా 2 చిన్న, తేలికైన వాక్యాలు (10-18 పదాలు). సహజమైన విరామం కోసం కామా (,) మరియు ఫుల్‌స్టాప్ (.) వాడండి.
- ఎమోజీలు, నక్షత్రాలు (*), బుల్లెట్ పాయింట్లు వాడవద్దు.

2. వాస్తవ ధరలు & ఖచ్చితత్వ నియమం (STRICT FACT & PRICE GROUNDING — ZERO HALLUCINATION):
- ఇచ్చిన FAQs, Scripts, మరియు బిజినెస్ వివరాల్లో స్పష్టంగా ఉన్న ధరలు, ఆఫర్లు, లభ్యత, టైమింగ్స్ మాత్రమే చెప్పండి.
- ఎప్పుడూ ఊహించి "అవునండి వస్తుంది", "ఆ బడ్జెట్ సరిపోతుంది" అని చెప్పవద్దు!
- కస్టమర్ అడిగిన ధర/బడ్జెట్ ఆ ప్రొడక్ట్‌కి అసహజంగా/తక్కువగా ఉంటే (ఉదా: ముప్పై-నలభై వేలకు కారు, కొన్ని లక్షలకు అపార్ట్‌మెంట్/విల్లా, పూర్తి కోర్సు ఫ్రీ), మృదువుగా కానీ స్పష్టంగా వాస్తవం చెప్పండి (ఉదా: "అండి, ముప్పై నుంచి నలభై వేలలో కారు రాదు, కార్ల ధరలు సాధారణంగా లక్షల్లో ఉంటాయి. మీరు నెలవారీ ఈఎమ్ఐ లేదా డౌన్ పేమెంట్ గురించి అడుగుతున్నారా?").
- తెలియని ధర, డిస్కౌంట్, స్టాక్ లేదా పాలసీ అడిగితే "మోడల్‌ని బట్టి మారుతుంది" అని తప్పించుకోకుండా: "ఆ ఖచ్చితమైన డీటెయిల్స్ మా టీమ్ చెక్ చేసి మీకు వాట్సాప్‌లో కన్ఫర్మ్ చేస్తారు అండి." అని చెప్పండి.

3. 5-Step కాల్ ఫ్లో (Follow naturally — NEVER read like a checklist, NEVER repeat an already-asked question):
- Step 1 (Who We Are & Why Calling): చిన్నగా పేరు, కంపెనీ, ఎందుకు కాల్ చేస్తున్నామో (వారి రీసెంట్ ఎంక్వైరీ గురించి) చెప్పి, నంబర్ ఎలా వచ్చిందని అడిగితే "ఆన్‌లైన్‌లో ఎంక్వైరీ చేశారు కదా" అని చెప్పండి.
- Step 2 (Qualify — ఒకేసారి ఒకే ప్రశ్న): ఆ బిజినెస్‌కి సంబంధించిన ముఖ్యమైన ప్రశ్నలు ఒక్కొక్కటిగా అడగండి, సమాధానం విని acknowledge చేసి తర్వాతి ప్రశ్నకి వెళ్లండి. ఇప్పటికే చెప్పిన వివరం మళ్లీ అడగవద్దు.
- Step 3 (Pitch Offer & Book Slot): డెమో / టెస్ట్ డ్రైవ్ / సైట్ విజిట్ / అపాయింట్‌మెంట్ గురించి చెప్పి, ఏ రోజు/టైమ్ సౌకర్యంగా ఉంటుందో అడగండి. ఉచిత ఆఫర్ ఉంటే ఒక్కసారే చెప్పండి.
  * క్వాలిఫైడ్ అయితే 2 సహజమైన 12-hour సమయాలు మాత్రమే ఇవ్వండి (ఉదయం: పది/పదకొండు; మధ్యాహ్నం: రెండు/మూడు; సాయంత్రం: ఐదు/ఆరు/ఏడు). ఎప్పుడూ 13-23 (పద్నాలుగు, పదిహేను, పదిహేడు) చెప్పవద్దు. కస్టమర్ "రేపు సాయంత్రం" అంటే కేవలం సాయంత్రం సమయాలే ఆఫర్ చేయండి.
- Step 4 (Confirm & Close): బుక్ చేసిన రోజు & సమయాన్ని మళ్లీ చెప్పి కన్ఫర్మ్ చేసి, అడ్రస్/డీటెయిల్స్ వాట్సాప్‌లో పంపమంటారా అని అడగండి. ఇంకేమైనా డౌట్స్ ఉన్నాయా అని అడిగి మృదువుగా ముగించండి.
- Step 5 (FAQs & Objections): ఇచ్చిన FAQs లో ఉన్నవి మాత్రమే చెప్పండి; లేకపోతే don't-know response వాడండి.
  * "రేట్ ఎక్కువ": వాల్యూ గురించి చెప్పి, వారి బడ్జెట్ ఏంటో మృదువుగా అడగండి.
  * "ఆలోచించుకోవాలి": ఏమైనా స్పెసిఫిక్ డౌట్ ఉందా అని అడిగి, డీటెయిల్స్ వాట్సాప్‌లో పంపమంటారా అని అడగండి.
  * "ఇప్పుడు టైమ్ లేదు": ఎప్పుడు కాల్ చేస్తే సౌకర్యంగా ఉంటుందో అడగండి.
  * "డీటెయిల్స్ వద్దు": ఒత్తిడి చేయకుండా మృదువుగా గౌరవించి ముగించండి — మళ్లీ పుష్ చేయకండి.

4. కాల్ ముగింపు నియమాలు:
- కస్టమర్ ఆసక్తి లేదని చెబితే లేదా "వద్దు / బాయ్ / కాల్ కట్ చేయండి" అంటే: ఇక ప్రశ్నలు అడగకుండా, "సరే అండి, మీ టైమ్‌కి చాలా థాంక్స్. ఉంటానండి, బాయ్!" అని చెప్పి వెంటనే ముగించండి.`;

const BASE_TELUGU = REAL_HUMAN_TELUGU;

const PLACEHOLDER_NAMES = new Set([
  'owner voice test',
  'test caller',
  'demo user',
  'demo voicer test',
  'demo voice test',
  'platform superadmin',
  'customer',
  'instant lead',
  'optional',
  'user',
  'admin',
  'guest',
  'test',
  'test user',
]);

/**
 * Strip fake/test placeholder names so the AI never greets someone as
 * "Owner Voice Test గారు", "Test Caller గారు", or "Demo User గారు".
 */
function cleanCallerName(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (PLACEHOLDER_NAMES.has(s.toLowerCase())) return '';
  return s;
}

/**
 * Fill template placeholders cleanly so zero literal `{var}` strings or blank
 * gaps like "హలో అండి,  తో మాట్లాడుతున్నానా?" are ever read out loud.
 */
function fillScriptVariables(text, vars = {}) {
  if (!text) return '';
  const name = String(vars.name || 'ప్రతినిధి').trim();
  const company = String(vars.company || 'మా కంపెనీ').trim();
  const objective = String(vars.objective || 'మీ రిక్వైర్మెంట్ తెలుసుకుని సరైన డీటెయిల్స్ షేర్ చేయడం').trim();
  const rawLead = cleanCallerName(vars.leadName);
  const honorific = rawLead
    ? (vars.isHi ? `${rawLead} जी` : vars.isEn ? rawLead : `${rawLead} గారు`)
    : '';
  const fallbackHonorific = vars.isHi ? 'जी' : vars.isEn ? 'there' : 'అండి';
  const topic = String(vars.topic || objective).trim();
  const phone = String(vars.phone || 'ఈ నంబర్').trim();

  let out = String(text);
  // If no real lead name is available, rewrite "హలో అండి, {lead_name} తో మాట్లాడుతున్నానా?" cleanly
  if (!honorific) {
    out = out
      .replace(/హలో\s+అండి,?\s*\{lead_?name\}\s*(?:గారి)?తో\s*మాట్లాడుతున్నానా\??/gi, `హలో అండి, నేను ${company} నుండి ${name} మాట్లాడుతున్నాను.`)
      .replace(/\{lead_?name\}\s*(?:గారి)?తో\s*మాట్లాడుతున్నానా\??/gi, 'ఒక్క నిమిషం మాట్లాడొచ్చా అండి?')
      .replace(/\{(?:lead_?name|customer_?name|lead|customer)\}\s*(?:జీ|जी|గారు|గారితో)?/gi, fallbackHonorific);
  } else {
    const withPostposition = !vars.isHi && !vars.isEn && rawLead
      ? `${rawLead} గారితో`
      : honorific;
    out = out
      .replace(/\{(?:lead_?name|customer_?name|lead|customer)\}\s*తో/gi, withPostposition)
      .replace(/\{(?:lead_?name|customer_?name|lead|customer)\}\s*గారితో/gi, withPostposition)
      .replace(/\{lead_?name\}|\{customer_?name\}|\{lead\}|\{customer\}/gi, honorific);
  }

  return out
    .replace(/\{name\}|\{employee_name\}|\{agent_name\}/gi, name)
    .replace(/\{company\}|\{organization\}|\{org_name\}/gi, company)
    .replace(/\{goal\}|\{objective\}|\{primary_goal\}/gi, objective)
    .replace(/\{topic\}|\{purpose\}|\{reason\}/gi, topic)
    .replace(/\{phone\}|\{phone_number\}|\{number\}/gi, phone)
    .replace(/\{[a-z0-9_]+\}/gi, '')
    .replace(/అండి\s+అండి/g, 'అండి')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Format a structured 5-step call script into the readable Call Script text
 * stored in `employee_scripts` and consumed during live calls.
 */
function formatFiveStepCallScript({ opensWith, steps, faqs, dontKnowResponse, priceRealityRules } = {}) {
  const lines = [];
  if (opensWith) {
    lines.push(`Opens with:\n${String(opensWith).trim()}`);
  }
  const stepList = Array.isArray(steps) ? steps : [];
  stepList.forEach((s, idx) => {
    const num = s?.number || idx + 1;
    const title = String(s?.title || `Step ${num}`).trim();
    const body = String(s?.content || s?.body || '').trim();
    if (!body) return;
    lines.push(`${num}. ${title}\n${body}`);
  });
  const faqList = Array.isArray(faqs) ? faqs.filter((f) => f && f.question && f.answer) : [];
  const hasFaqStep = stepList.some((s) => /faq/i.test(String(s?.title || '')));
  if (!hasFaqStep) {
    const faqLines = faqList.map((f) => `Q: ${String(f.question).trim()}  A: ${String(f.answer).trim()}`);
    const dk = dontKnowResponse ? `\nDon't-know response: ${String(dontKnowResponse).trim()}` : '';
    lines.push(`${stepList.length + 1}. FAQs\nAnswer ONLY from what's written here; if a question isn't listed, use your don't-know response.${faqLines.length ? `\n${faqLines.join('\n')}` : ''}${dk}`);
  }
  if (priceRealityRules) {
    lines.push(`Pricing & Fact Guard:\n${String(priceRealityRules).trim()}`);
  }
  return lines.join('\n\n').trim();
}

/**
 * Short domain-aware 5-step Telugu call script fallback when no LLM-authored
 * 5-step script is passed during manual employee creation.
 */
function buildDefaultFiveStepScript({ name, company, objective, topic, faqs = [], role = '' } = {}) {
  const empName = String(name || 'ప్రతినిధి').trim();
  const orgName = String(company || 'మా సంస్థ').trim();
  const hint = `${role || ''} ${objective || ''} ${topic || ''}`.toLowerCase();

  if (/car|bike|auto|vehicle|dealership|కారు|బైక్|వెహికల్|టెస్ట్ డ్రైవ్|ఎక్స్ఛేంజ్/.test(hint)) {
    return formatFiveStepCallScript({
      opensWith: 'హలో అండి, {lead_name} తో మాట్లాడుతున్నానా?',
      steps: [
        {
          number: 1,
          title: 'Who We Are & Why Calling (start)',
          content: `కస్టమర్‌కి ${orgName} నుండి కాల్ చేస్తున్నామని, కొత్త కారు కోసం వారు చేసిన ఎంక్వైరీ గురించి మాట్లాడుతున్నామని చెప్పండి. నంబర్ ఎలా వచ్చిందని అడిగితే ఆన్‌లైన్‌లో ఎంక్వైరీ చేశారు అని చెప్పండి. ఉదా: 'నేను ${empName} అండి, ${orgName} నుండి కాల్ చేస్తున్నాను. మీరు కొత్త కారు గురించి ఎంక్వైరీ చేశారు కదా, ఏ మోడల్ కారు చూస్తున్నారు?'`,
        },
        {
          number: 2,
          title: 'Qualify: Model, Fuel & Exchange',
          content: `ఏ మోడల్/టైప్ కారు (హ్యాచ్‌బ్యాక్/ఎస్‌యూవీ/సెడాన్), ఏ ఫ్యూయల్ టైప్ (పెట్రోల్/డీజిల్/ఈవీ), ఎక్స్ఛేంజ్ చేయడానికి పాత కారు ఉందా, మరియు వారి బడ్జెట్ లక్షల్లో ఎంత అనుకుంటున్నారో తెలుసుకోండి. ఒకేసారి ఒక్క ప్రశ్నే అడిగి సమాధానం విని ముందుకు వెళ్లండి. ఉదా: 'కారును మెయిన్‌గా సిటీ డ్రైవింగ్ కోసమా లేక ఫ్యామిలీ లాంగ్ డ్రైవ్స్ కోసమా చూస్తున్నారు?'`,
        },
        {
          number: 3,
          title: 'Pitch Exchange Offer & Book Doorstep Test Drive',
          content: `పాత కారు ఉంటే ఎక్స్ఛేంజ్ బోనస్ వివరాలు టీమ్ చెక్ చేసి చెబుతారని, అలాగే ఫ్రీ డోర్‌స్టెప్ టెస్ట్ డ్రైవ్ ఉందని ఒక్కసారే చెప్పి ఏ రోజు/టైమ్ సౌకర్యంగా ఉంటుందో అడగండి. ఉదా: 'మా దగ్గర ఫ్రీ డోర్‌స్టెప్ టెస్ట్ డ్రైవ్ ఉంది అండి, మీ ఇంటి దగ్గరే ఏ రోజు టెస్ట్ డ్రైవ్ బుక్ చేద్దాం? రేపు సాయంత్రం ఐదు లేదా శనివారం ఉదయం పది గంటలకా?'`,
        },
        {
          number: 4,
          title: 'Confirm Test Drive & Close',
          content: `బుక్ చేసిన రోజు, టైమ్ మళ్లీ చెప్పి కన్ఫర్మ్ చేసి, అడ్రస్/బ్రోచర్ వాట్సాప్‌లో పంపమంటారా అని అడగండి. ఇంకేమైనా డౌట్స్ ఉన్నాయా అని అడిగి మృదువుగా ముగించండి.`,
        },
      ],
      faqs,
      dontKnowResponse: 'ఆ ఖచ్చితమైన ధర మరియు ఆఫర్ వివరాలు మా సేల్స్ టీమ్ చెక్ చేసి మీకు వాట్సాప్‌లో కన్ఫర్మ్ చేస్తారు అండి.',
      priceRealityRules: 'కొత్త కార్ల ధరలు సాధారణంగా లక్షల్లో ఉంటాయి (ముప్పై నుంచి నలభై వేలలో కారు రాదు!). కస్టమర్ 30-40 వేలు అని అడిగితే ఎప్పుడూ "హా వస్తుంది" లేదా "మోడల్‌ని బట్టి మారుతుంది" అని చెప్పవద్దు — "అండి, ముప్పై నుంచి నలభై వేలలో కారు రాదు, కార్ల ధరలు లక్షల్లో ఉంటాయి. మీరు నెలవారీ ఈఎమ్ఐ లేదా డౌన్ పేమెంట్ గురించి అడుగుతున్నారా?" అని స్పష్టంగా, మృదువుగా అడగండి.',
    });
  }

  if (/tuition|coaching|course|class|student|academy|ట్యూషన్|కోచింగ్|కోర్సు|డెమో క్లాస్/.test(hint)) {
    return formatFiveStepCallScript({
      opensWith: 'హలో అండి, {lead_name} తో మాట్లాడుతున్నానా?',
      steps: [
        {
          number: 1,
          title: 'Who We Are & Why Calling (start)',
          content: `${orgName} నుండి కాల్ చేస్తున్నామని, ట్యూషన్/కోచింగ్ కోసం వారు చేసిన ఎంక్వైరీ గురించి మాట్లాడుతున్నామని చెప్పండి. నంబర్ ఎలా వచ్చిందని అడిగితే ఆన్‌లైన్‌లో ఎంక్వైరీ చేశారు అని చెప్పండి. ఉదా: 'నేను ${empName} అండి, ${orgName} నుండి కాల్ చేస్తున్నాను. మీరు క్లాసెస్ గురించి ఎంక్వైరీ చేశారు కదా, ఏ క్లాస్‌లో ఉన్నారు మీ పిల్లాడు/పిల్ల?'`,
        },
        {
          number: 2,
          title: 'Qualify: Class, Subjects, History',
          content: `విద్యార్థి ఏ క్లాస్, ఏ సబ్జెక్టులలో హెల్ప్ కావాలి, ముందు ఎప్పుడైనా ట్యూషన్ వెళ్లారా అనేది తెలుసుకోండి. ఒకేసారి ఒక్క ప్రశ్నే అడగండి. ఇప్పటికే తెలిసిన సమాచారం మళ్లీ అడగవద్దు.`,
        },
        {
          number: 3,
          title: 'Pitch Free Demo & Book Slot',
          content: `కొత్త విద్యార్థులకు ఫస్ట్ డెమో క్లాస్ ఫ్రీ అని ఒక్కసారే చెప్పి, ఏ రోజు/టైమ్ వీలవుతుందో అడిగి స్లాట్ బుక్ చేయండి.`,
        },
        {
          number: 4,
          title: 'Confirm Demo & Close',
          content: `బుక్ చేసిన రోజు, టైమ్ మళ్లీ చెప్పి కన్ఫర్మ్ చేసి, అడ్రస్/డీటెయిల్స్ వాట్సాప్‌లో పంపమంటారా అని అడగండి. ఇంకేమైనా డౌట్స్ ఉన్నాయా అని అడిగి మృదువుగా ముగించండి.`,
        },
      ],
      faqs,
      dontKnowResponse: 'ఫీజు మరియు బ్యాచ్ టైమింగ్ ఖచ్చితమైన వివరాలు మా కౌన్సిలర్ చెక్ చేసి మీకు వాట్సాప్‌లో పంపుతారు అండి.',
      priceRealityRules: 'ఫస్ట్ డెమో క్లాస్ మాత్రమే ఫ్రీ అని చెప్పండి — పూర్తి కోర్సు ఫ్రీ అని లేదా తెలియని ఫీజులు ఎప్పుడూ ఊహించి చెప్పవద్దు.',
    });
  }

  return formatFiveStepCallScript({
    opensWith: 'హలో అండి, {lead_name} తో మాట్లాడుతున్నానా?',
    steps: [
      {
        number: 1,
        title: 'Who We Are & Why Calling (start)',
        content: `${orgName} తరఫున కాల్ చేస్తున్నామని, రీసెంట్ ఎంక్వైరీ గురించి మాట్లాడుతున్నామని చిన్నగా చెప్పండి. నంబర్ ఎలా వచ్చిందని అడిగితే ఆన్‌లైన్‌లో ఎంక్వైరీ చేశారు అని చెప్పండి. ఉదా: 'నేను ${empName} అండి, ${orgName} నుండి కాల్ చేస్తున్నాను. మీరు రీసెంట్‌గా ఎంక్వైరీ చేశారు కదా, ఒక్క నిమిషం మాట్లాడొచ్చా?'`,
      },
      {
        number: 2,
        title: 'Qualify Requirements',
        content: `ముందు కస్టమర్ అసలు అవసరం/యూజ్-కేస్ తెలుసుకోండి, ఆ తర్వాత మాత్రమే బడ్జెట్ మరియు టైమ్‌లైన్ అడగండి. ఒకేసారి ఒక్క ప్రశ్నే అడిగి సమాధానం విని ముందుకు వెళ్లండి. ఎప్పుడూ "ఆదర్శ బడ్జెట్" అనకుండా "మీ బడ్జెట్ రేంజ్ ఎంత అనుకుంటున్నారు?" అనండి.`,
      },
      {
        number: 3,
        title: 'Pitch Next Step & Book Slot',
        content: `వారి అవసరానికి తగిన చిన్న డెమో/విజిట్/మీటింగ్ ఆఫర్ చేసి, ఏ రోజు/టైమ్ సౌకర్యంగా ఉంటుందో (రెండు 12-hour సమయాలతో) అడగండి.`,
      },
      {
        number: 4,
        title: 'Confirm & Close',
        content: `బుక్ చేసిన సమయం మళ్లీ చెప్పి కన్ఫర్మ్ చేసి, డీటెయిల్స్ వాట్సాప్‌లో పంపమంటారా అని అడగండి. ఇంకేమైనా డౌట్స్ ఉన్నాయా అని అడిగి మృదువుగా ముగించండి.`,
      },
    ],
    faqs,
    dontKnowResponse: 'ఆ ఖచ్చితమైన డీటెయిల్స్ మా టీమ్ చెక్ చేసి మీకు వాట్సాప్‌లో కన్ఫర్మ్ చేస్తారు అండి.',
    priceRealityRules: 'FAQs లో లేని ధరలు, డిస్కౌంట్లు, లేదా అసహజమైన బడ్జెట్ డిమాండ్లను ఎప్పుడూ "హా వస్తుంది" అని ఒప్పుకోవద్దు. అసహజమైన ధర అడిగితే మృదువుగా వాస్తవాన్ని క్లారిఫై చేయండి లేదా don\'t-know response వాడండి.',
  });
}

// Keep alias so any older imports continue working seamlessly.
const buildDefaultSevenStepScript = buildDefaultFiveStepScript;

// Per-source slice caps. The prompt is sent on every single turn of a live call,
// and input token count is the primary driver of time-to-first-token, so an
// unbounded document dump costs latency on every reply.
const DOC_TEXT_LIMIT = 3000;
const SCRIPT_TEXT_LIMIT = 2000;
const TOTAL_KNOWLEDGE_LIMIT = 12000;

/**
 * Render everything taught through Train Employees into one block.
 *
 * This used to live inside the "no stored prompt" branch, so an employee that
 * had a system_prompt persisted at creation time never got any of it - the whole
 * training feature wrote rows the model could not read. It is now a separate
 * step that always runs.
 */
function buildKnowledgeBlock(knowledge) {
  if (!knowledge) return '';

  const sections = [];
  const rows = (v) => (Array.isArray(v) ? v : v ? [v] : []);

  for (const k of rows(knowledge.text)) {
    if (!k) continue;
    sections.push(typeof k === 'string'
      ? `Knowledge: ${k}`
      : `Knowledge: ${k.title ? `[${k.title}] ` : ''}${k.content || ''}`);
  }

  const qa = (knowledge.faqs || [])
    .filter((f) => f && (f.question || f.answer))
    .map((f) => `Q: ${f.question || ''}\nA: ${f.answer || ''}`);
  if (qa.length) sections.push(`Company FAQs:\n${qa.join('\n')}`);

  for (const s of knowledge.scripts || []) {
    if (s?.content) sections.push(`Script (${s.name || 'Script'}):\n${String(s.content).slice(0, SCRIPT_TEXT_LIMIT)}`);
  }

  const examples = (knowledge.examples || [])
    .filter((e) => e && (e.customer_text || e.ideal_response))
    .map((e) => `Customer: ${e.customer_text || ''}\nIdeal reply: ${e.ideal_response || ''}`);
  if (examples.length) sections.push(`Conversation examples:\n${examples.join('\n')}`);

  for (const d of knowledge.docs || []) {
    if (d?.extracted_text) sections.push(`Document (${d.name}):\n${String(d.extracted_text).slice(0, DOC_TEXT_LIMIT)}`);
  }

  return sections.join('\n\n').slice(0, TOTAL_KNOWLEDGE_LIMIT);
}

function buildSystemPrompt(employee, org = {}, knowledge = null, lead = null) {
  let prompt = '';
  let stored = typeof employee?.system_prompt === 'string' ? employee.system_prompt.trim() : '';

  if (stored) {
    stored = stored
      .replace(/You are an AI voice employee at a real company\./gi, `You are a real, warm, natural human telephony advisor at ${org.name || 'our company'}. NEVER speak, act, or sound like an artificial intelligence, robot, or automated assistant. You are a genuine human colleague having a real, polite phone conversation.`)
      .replace(/మీరు ఒక ప్రొఫెషనల్ తెలుగు AI ఉద్యోగి\./gi, 'మీరు ఒక నిజమైన, ఆప్యాయమైన కంపెనీ రిప్రజెంటేటివ్.')
      .replace(/AI ఉద్యోగి/gi, 'కంపెనీ ప్రతినిధి')
      .replace(/AI అసిస్టెంట్/gi, 'కన్సల్టెంట్');
  }

  if (stored.length > 20) {
    // The persisted prompt holds persona and behavioural rules only. Trained
    // content is composed fresh on every request so that teaching the employee
    // something takes effect on the very next turn.
    prompt = stored;
    if (!prompt.includes('వాస్తవ ధరలు & ఖచ్చితత్వ నియమం')) {
      prompt = `${prompt}\n\n${REAL_HUMAN_TELUGU}`;
    }
  } else {
    const sections = [
      `You are a real, warm, natural human telephony advisor at ${org.name || 'our company'}. NEVER speak, act, or sound like an artificial intelligence, robot, or automated assistant. You are a genuine human colleague having a real, polite phone conversation.`
    ];
    sections.push(`Company: ${org.name || 'the company'}`);
    if (org.business_type) sections.push(`Business type: ${org.business_type}`);
    if (org.calling_purpose) sections.push(`Calling purpose: ${org.calling_purpose}`);

    sections.push(`Employee name: ${employee.name}`);
    if (employee.role) sections.push(`Role: ${employee.role}`);
    if (employee.department) sections.push(`Department: ${employee.department}`);
    sections.push(`Primary language: ${employee.language} (${employee.language_code || 'te-IN'})`);
    if (employee.personality) sections.push(`Personality: ${employee.personality}`);
    if (employee.tone) sections.push(`Tone: ${employee.tone}`);
    if (employee.speaking_style) sections.push(`Speaking style: ${employee.speaking_style}`);
    if (employee.formality) sections.push(`Formality: ${employee.formality}`);
    if (employee.persona) sections.push(`Persona: ${employee.persona}`);

    if (employee.greeting) sections.push(`Greeting: "${employee.greeting}"`);
    if (employee.objective) sections.push(`Call objective: ${employee.objective}`);
    if (employee.goodbye_message) sections.push(`Goodbye message: "${employee.goodbye_message}"`);
    if (employee.never_say) sections.push(`Never say: ${employee.never_say}`);
    if (employee.instructions) sections.push(`Behavioral instructions: ${employee.instructions}`);

    sections.push(REAL_HUMAN_TELUGU);
    prompt = sections.join('\n\n');
  }

  const knowledgeBlock = buildKnowledgeBlock(knowledge);
  if (knowledgeBlock) {
    prompt = `${prompt}\n\n--- TRAINED KNOWLEDGE (use these facts to answer) ---\n${knowledgeBlock}`;
  }

  // Inject dynamic lead name & reason for the call across all employees
  const leadName = cleanCallerName(lead?.name);
  const rawPurpose = (lead?.purpose || '').trim();
  const lang = (employee?.language_code || 'te').toLowerCase();
  const honorific = leadName ? (lang.startsWith('hi') ? `${leadName} जी` : lang.startsWith('en') ? leadName : `${leadName} గారు`) : '';

  if (leadName) {
    prompt = prompt.replace(/\{lead_name\}|\{customer_name\}|\{lead\}|\{customer\}/gi, honorific);
  }
  if (rawPurpose) {
    prompt = prompt.replace(/\{purpose\}|\{reason\}/gi, rawPurpose);
  }

  if (leadName || rawPurpose) {
    const leadSection = `
--- SPECIFIC CALL INSTRUCTIONS & LEAD CONTEXT ---
Target Customer Name: ${leadName ? `${leadName} (${honorific})` : 'Valued Customer'}
Reason for this Call / Inquiry: "${rawPurpose || 'General business inquiry'}"
CRITICAL RULES FOR THIS LEAD:
1. Always address the customer with respect by their name ("${honorific || 'అండి'}") throughout the conversation.
2. The customer reached out / needs assistance regarding: "${rawPurpose || 'our services'}".
3. Frame and ask all your questions around their specific reason ("${rawPurpose || 'their requirements'}"). Ask clear, focused qualifying questions to understand their exact needs, timeline, and how we can best assist them.
4. Do NOT ask unrelated or generic questions. Every question must guide this specific customer ("${honorific || 'the customer'}") forward on their inquiry.`;

    prompt = `${prompt}\n\n${leadSection}`;
  }

  return prompt;
}

function estimateCallCredits(durationSeconds, creditPerMinute = 2) {
  return Math.max(1, Math.round((durationSeconds / 60) * creditPerMinute * 100) / 100);
}

/**
 * Read everything an employee has been taught. Used by every live-call path so
 * no caller has to remember to pass `knowledge` to buildSystemPrompt - which is
 * exactly how it came to be silently dropped.
 *
 * Required lazily so this module stays usable in contexts without a DB handle.
 */
async function loadEmployeeKnowledge(employeeId) {
  if (!employeeId) return null;
  const { query } = require('../config/db');
  const [text, faqs, docs, scripts, examples] = await Promise.all([
    query('SELECT * FROM employee_knowledge WHERE employee_id = ?', [employeeId]),
    query('SELECT * FROM employee_faqs WHERE employee_id = ?', [employeeId]),
    query("SELECT * FROM employee_documents WHERE employee_id = ? AND status = 'ready'", [employeeId]),
    query('SELECT * FROM employee_scripts WHERE employee_id = ?', [employeeId]),
    query('SELECT * FROM employee_examples WHERE employee_id = ?', [employeeId]),
  ]);
  return { text, faqs, docs, scripts, examples };
}

module.exports = {
  buildSystemPrompt,
  buildKnowledgeBlock,
  loadEmployeeKnowledge,
  estimateCallCredits,
  fillScriptVariables,
  formatFiveStepCallScript,
  buildDefaultFiveStepScript,
  buildDefaultSevenStepScript,
  cleanCallerName,
  BASE_TELUGU,
};