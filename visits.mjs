const weekdays = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const words = `शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ`.split(' ');
const numbers = new Map(words.map((word, index) => [word, index]));
for (const [word, index] of Object.entries({ पांच: 5, 'छः': 6, पन्द्रह: 15, पन्दरह: 15, उनासी: 79, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, chaudah: 14, pandrah: 15 })) numbers.set(word, index);
const unit = `(?:[0-9]+(?:\\.[0-9]+)?|${[...numbers.keys()].sort((a, b) => b.length - a.length).join('|')})`;
const number = `(?:${unit}\\s+सौ(?:\\s+${unit})?|${unit})`;
const start = '(?<![\\p{L}\\p{M}\\d.])';
const end = '(?![\\p{L}\\p{M}\\d.])';

export function normalize(text) {
  return text.toLowerCase().normalize('NFC').replace(/[०-९]/g, digit => '०१२३४५६७८९'.indexOf(digit)).trim();
}

export function isAffirmative(text) {
  return /^(?:हाँ|हां|हा|haan|han|जी|ji|जी हाँ|हाँ जी|सही है|सेव करो|ठीक|ठीक है|theek hai|बिल्कुल|yes)$/.test(text);
}

function value(word) {
  const hundred = word.match(/^(.+?)\s+सौ(?:\s+(.+))?$/);
  if (hundred) return value(hundred[1]) * 100 + (hundred[2] ? value(hundred[2]) : 0);
  return numbers.get(word) ?? Number(word);
}

export function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function visitDate(text, now = new Date()) {
  text = normalize(text);
  if (/\s(?:या|or)\s/.test(text)) return '';
  const monthNames = ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
  text = text.replace(/दिसम्बर/g, 'दिसंबर').replace(/नवम्बर/g, 'नवंबर').replace(/सितम्बर/g, 'सितंबर');
  const dayOfMonth = text.match(new RegExp(`${start}(${number})\\s*(?:तारीख़?|tarikh)(?:\\s+को)?`, 'u'));
  const weekday = weekdays.findIndex(day => text.includes(day));
  const monthOffset = text.match(new RegExp(`${start}(${number})\\s*महीने?\\s*(?:के\\s+)?बाद`, 'u'));
  if (monthOffset || /अगले महीने/.test(text)) {
    const months = monthOffset ? value(monthOffset[1]) : 1;
    if (!Number.isInteger(months) || months < 1 || months > 12) return '';
    const date = new Date(now.getFullYear(), now.getMonth() + months, 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const day = dayOfMonth ? value(dayOfMonth[1]) : weekday >= 0 ? 1 + (weekday - date.getDay() + 7) % 7 : Math.min(now.getDate(), last);
    if (!Number.isInteger(day) || day < 1 || day > last) return '';
    date.setDate(day);
    return dateKey(date);
  }
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const date = new Date(+iso[1], +iso[2] - 1, +iso[3]);
    return dateKey(date) === iso[0] && iso[0] >= dateKey(now) ? iso[0] : '';
  }
  const relative = text.match(new RegExp(`${start}(${number})\\s*(दिन|हफ्ते|हफ़्ते|सप्ताह|hafte|din)\\s*(?:के\\s+)?(?:बाद|baad|में)`, 'u'));
  const months = monthNames.join('|');
  const dayFirst = text.match(new RegExp(`${start}(${number})\\s+(${months})${end}`, 'u'));
  const monthFirst = text.match(new RegExp(`(${months})\\s+(${number})${end}`, 'u'));
  const numeric = text.match(/^([0-9]{1,2})\/([0-9]{1,2})(?:\s+को)?[।.]?$/);
  if (dayFirst || monthFirst || numeric) {
    const month = numeric ? Number(numeric[2]) - 1 : monthNames.indexOf(dayFirst?.[2] ?? monthFirst[1]);
    const day = value(numeric?.[1] ?? dayFirst?.[1] ?? monthFirst[2]);
    const date = new Date(now.getFullYear(), month, day);
    if (dateKey(date) < dateKey(now)) date.setFullYear(date.getFullYear() + 1);
    return date.getMonth() === month && date.getDate() === day ? dateKey(date) : '';
  }
  if (dayOfMonth) {
    const day = value(dayOfMonth[1]);
    if (!Number.isInteger(day) || day < 1 || day > 31) return '';
    for (let offset = 0; offset <= 2; offset++) {
      const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const candidate = new Date(month.getFullYear(), month.getMonth(), day);
      if (candidate.getMonth() === month.getMonth() && dateKey(candidate) >= dateKey(now)) return dateKey(candidate);
    }
  }
  let days;
  if (relative) days = value(relative[1]) * (/दिन|din/.test(relative[2]) ? 1 : 7);
  else if (/अगले\s+(?:हफ्ते|हफ़्ते|सप्ताह)|agle\s+hafte/.test(text)) days = weekday >= 0 ? ((8 - now.getDay()) % 7 || 7) + (weekday + 6) % 7 : 7;
  else if (/परसों?|parson/.test(text)) days = 2;
  else if (/(?:^|\s)(?:कल|kal)(?=$|[\s।,.])/.test(text)) days = 1;
  else if (/आज|\baaj\b/.test(text)) days = 0;
  else if (weekday >= 0) days = (weekday - now.getDay() + 7) % 7;
  if (!Number.isInteger(days) || days < 0 || days > 365) return '';
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function categoryOf(text) {
  text = normalize(text);
  if (/गर्भ|pregnant|garbh/.test(text)) return 'गर्भवती';
  if (/प्रसूता|प्रसव के बाद|माँ\s+बच्चा\s+दोनों|मा\s+बच्चा\s+दोनों|postnatal/.test(text)) return 'प्रसूता';
  if (/नवजात|newborn/.test(text)) return 'नवजात';
  if (/बच्च|शिशु|child/.test(text)) return 'बच्चा';
  if (/अन्य|other/.test(text)) return 'अन्य';
  return '';
}

export function visitMeasurements(raw, category) {
  const text = normalize(raw);
  const beforeFollowup = text.split(followup)[0];
  const month = category === 'गर्भवती' && (beforeFollowup.match(new RegExp(`${start}(${number})(?:वें|वां|वाँ|वा)?\\s*(?:महीन|mahine)(?![ेा]?\\s+(?:बाद|में))`, 'u'))
    || beforeFollowup.match(new RegExp(`महीना\\s+(${number})${end}`, 'u')));
  const weeks = category === 'गर्भवती' && beforeFollowup.match(new RegExp(`${start}(${number})\\s*(?:हफ्ते|हफ़्ते|सप्ताह)${end}(?!\\s+(?:बाद|में))`, 'u'));
  const kilos = text.match(new RegExp(`${start}(?:(साढ़े|साढ़े|सवा|पौने)\\s+(${number})|(${number})\\s+दशमलव\\s+(${unit}(?:\\s+${unit})*)|(${number}|ढाई|डेढ़|डेढ़))\\s*(?:किलोग्राम|किलो|केजी|kilo|kg)${end}`, 'u'));
  const grams = text.match(new RegExp(`${start}(${number})\\s*(?:ग्राम|grams?|g)${end}`, 'u'));
  const pressure = text.match(new RegExp(`${start}(${number})\\s*(?:/|बटा|बाई|बाय|by|over)\\s*(${number})${end}`, 'u'))
    || text.match(new RegExp(`(?:बी\\s*पी|bp)\\s*(${number})\\s*से\\s*(${number})${end}|^(${number})\\s*से\\s*(${number})[।.]?$`, 'u'));
  const bpWord = text.match(/(?:(?:बी\s*पी|bp)\s*|^)(सामान्य|नॉर्मल|normal|हाई|उच्च|high|लो|कम|low)/);
  const result = {};
  if (month) result.month = value(month[1]);
  if (weeks) result.pregnancyWeeks = value(weeks[1]);
  if (kilos) {
    let kilograms;
    if (kilos[1]) kilograms = value(kilos[2]) + (kilos[1] === 'सवा' ? 0.25 : kilos[1] === 'पौने' ? -0.25 : 0.5);
    else if (kilos[3]) kilograms = Number(`${value(kilos[3])}.${kilos[4].split(/\s+/).map(value).join('')}`);
    else if (kilos[5] === 'ढाई') kilograms = 2.5;
    else if (/डे[ढ़ढ़]/.test(kilos[5])) kilograms = 1.5;
    else kilograms = value(kilos[5]);
    const remainder = kilos[0].length + kilos.index;
    if (grams && /^\s*(?:और\s+)?$/.test(text.slice(remainder, grams.index)) && grams.index >= remainder) kilograms += value(grams[1]) / 1000;
    result.weight = Math.round(kilograms * 1000) / 1000;
  } else if (grams) result.weight = value(grams[1]) / 1000;
  if (pressure && !locallyNegated(text.slice(pressure.index + pressure[0].length))) result.bp = `${value(pressure[1] ?? pressure[3])}/${value(pressure[2] ?? pressure[4])}`;
  else if (bpWord && !locallyNegated(text.slice(bpWord.index + bpWord[0].length))) {
    result.bp = /हाई|उच्च|high/.test(bpWord[1]) ? 'हाई' : /लो|कम|low/.test(bpWord[1]) ? 'लो' : 'सामान्य';
  }
  return result;
}

export function invalidMeasurement(field, measurement) {
  if (measurement == null || measurement === '') return false;
  if (field === 'month') return !Number.isInteger(measurement) || measurement < 1 || measurement > 9;
  if (field === 'weight') return !Number.isFinite(measurement) || measurement < 0.5 || measurement > 120;
  if (field === 'bp' && !['सामान्य','हाई','लो'].includes(measurement)) {
    const [systolic, diastolic] = measurement.split('/').map(Number);
    return !Number.isInteger(systolic) || systolic < 60 || systolic > 250 || !Number.isInteger(diastolic) || diastolic <= 0 || diastolic >= systolic;
  }
  return false;
}

const followup = /अगली\s+(?:मुलाकात|विजिट|visit)|अगला\s+दौरा|agli\s+visit|next visit/;
function locallyNegated(tail) {
  return /^\s*(?:(?:दी|दिया|लगा|लगाया|ली|लिया|की|किया|गोली|गोलियाँ|टैबलेट|इंजेक्शन|है|था|थी|given|taken)\s+){0,2}(?:नहीं|नही|nahi|not)(?=$|[\s,।.;!?])/.test(tail);
}
const treatmentNames = { आयरन: /आयरन|आइरन|आई\s*एफ\s*ए|\b(?:ifa|iron)\b/g, कैल्शियम: /कैल्शियम|\bcalcium\b/g, टीटी: /टी\s*टी|\btt\b/g, टीका: /टीका|\bvaccine\b/g };
export function treatments(raw) {
  const text = normalize(raw);
  const changes = {};
  const hits = Object.entries(treatmentNames).flatMap(([name, pattern]) => [...text.matchAll(pattern)].map(match => ({ name, index: match.index, end: match.index + match[0].length }))).sort((a,b) => a.index - b.index);
  hits.forEach(({name, end}, i) => {
    const clause = text.slice(end, hits[i+1]?.index ?? text.length).split(/[,।;]|\sलेकिन\s/)[0];
    changes[name] = !locallyNegated(clause);
  });
  return changes;
}

export function parseVisit(raw, now = new Date()) {
  const text = normalize(raw);
  const category = '(?:गर्भवती|गर्भवति|garbhvati|garbhwati|pregnant|प्रसूता|माँ\\s+बच्चा\\s+दोनों|नवजात|newborn|बच्चा|बच्ची|child|अन्य|other)';
  const withoutPrefix = text.replace(new RegExp(`^${category}${end}[,，।\\s]+`, 'u'), '');
  const boundary = new RegExp(`[,，।]|\\s+(?=(?:${number}(?:वें|वां|वाँ)?\\s*(?:महीन|mahine))|${category}${end}|(?:का|की|के)\\s+(?:${category}|बी\\s*पी|bp|व(?:ज़|ज)न|weight)|(?:महीना|बी\\s*पी|bp|व(?:ज़|ज)न|weight|आयरन|iron|अगली|अगला)${end})`, 'iu');
  const sourceName = raw.trim().slice(text.length - withoutPrefix.length).split(boundary)[0].trim();
  const name = sourceName.replace(/\s+(?:जी|का|की|के)$/u, '');
  const hasBoundary = withoutPrefix !== text || name !== text;
  const categoryValue = categoryOf(text);
  const date = visitDate(text.split(followup).at(-1), now);
  return {
    name: hasBoundary ? patientName(name) : '', category: categoryValue,
    date,
    ...(date && /^\d{1,2}\/\d{1,2}$/.test(text) ? {} : visitMeasurements(text.split(followup)[0], categoryValue)),
    medicine: Object.entries(treatments(raw)).filter(([, given]) => given).map(([name]) => name).join(', '),
    raw,
  };
}

export function patientName(raw) {
  const name = raw.trim().replace(/\s+जी[।.]?$/, '');
  const first = normalize(name).split(/\s+/)[0];
  const reserved = ['कल','आज','परसों','परसो','यह','ये','वह','हाँ','हां','हा','नहीं','नही','ना','जी','मुझे','हेलो','नमस्ते','अगली','अगले','बीपी','बी','bp','वजन','वज़न','weight','किसकी', ...weekdays];
  return !reserved.includes(first) && !/[?।!,]/.test(name) && /^[\p{L}\p{M} .'-]{2,80}$/u.test(name) ? name : '';
}

export function visitFieldValue(field, raw, now = new Date()) {
  const text = normalize(raw).replace(/[.!?।,]+$/g, '');
  if (!text) return undefined;
  switch (field) {
    case 'name': return patientName(raw.trim().replace(/[.!?।,]+$/g, '')) || undefined;
    case 'pregnant':
    case 'iron':
      if (isAffirmative(text)) return 'yes';
      if (/^(?:(?:जी|ji)\s+)?(?:नहीं|नही|ना|nahi|no)$/.test(text)) return 'no';
      return undefined;
    case 'month': {
      const bare = new RegExp(`^${number}$`, 'u');
      return bare.test(text) ? value(text) : visitMeasurements(text, 'गर्भवती').month;
    }
    case 'bp':
      if (/^(?:ज़्यादा|ज्यादा|अधिक)$/.test(text)) return 'हाई';
      return visitMeasurements(text).bp;
    case 'date': return visitDate(text, now) || undefined;
    default: return undefined;
  }
}

export function dueThisWeek(records, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + (7 - now.getDay()) % 7);
  const open = records.filter(record => !record.done).sort((a, b) => a.date.localeCompare(b.date));
  const today = dateKey(now);
  return { due: open.filter(record => record.date >= today && record.date <= dateKey(end)), next: open.find(record => record.date > dateKey(end)), overdue: open.filter(record => record.date < today) };
}
