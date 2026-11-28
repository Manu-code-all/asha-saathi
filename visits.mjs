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
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const date = new Date(+iso[1], +iso[2] - 1, +iso[3]);
    return dateKey(date) === iso[0] && iso[0] >= dateKey(now) ? iso[0] : '';
  }
  const relative = text.match(new RegExp(`${start}(${number})\\s*(दिन|हफ्ते|हफ़्ते|सप्ताह|hafte|din)\\s*(?:के\\s+)?(?:बाद|baad)`, 'u'));
  const dayOfMonth = text.match(new RegExp(`${start}(${number})\\s*(?:तारीख़?|tarikh)(?:\\s+को)?`, 'u'));
  if (dayOfMonth) {
    const day = value(dayOfMonth[1]);
    if (!Number.isInteger(day) || day < 1 || day > 31) return '';
    for (let offset = 0; offset <= 2; offset++) {
      const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const candidate = new Date(month.getFullYear(), month.getMonth(), day);
      if (candidate.getMonth() === month.getMonth() && dateKey(candidate) >= dateKey(now)) return dateKey(candidate);
    }
  }
  const weekday = weekdays.findIndex(day => text.includes(day));
  let days;
  if (relative) days = value(relative[1]) * (/दिन|din/.test(relative[2]) ? 1 : 7);
  else if (/अगले\s+(?:हफ्ते|हफ़्ते|सप्ताह)|agle\s+hafte/.test(text)) days = weekday >= 0 ? ((8 - now.getDay()) % 7 || 7) + (weekday + 6) % 7 : 7;
  else if (/परसों|parson/.test(text)) days = 2;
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
  if (/नवजात|newborn/.test(text)) return 'नवजात';
  if (/बच्च|शिशु|child/.test(text)) return 'बच्चा';
  if (/अन्य|other/.test(text)) return 'अन्य';
  return '';
}

export function visitMeasurements(raw) {
  const text = normalize(raw);
  const month = text.match(new RegExp(`${start}(${number})\\s*(?:महीन|mahine)`, 'u'));
  const weight = text.match(new RegExp(`${start}(${number})\\s*(?:किलो|केजी|kg|kilo)${end}`, 'u'));
  const pressure = text.match(new RegExp(`${start}(${number})\\s*(?:/|बटा|बाई|बाय|by|over)\\s*(${number})${end}`, 'u'));
  const normal = /(?:बी\s*पी|bp)\s*(सामान्य|नॉर्मल|normal)/.test(text) || /^(सामान्य|नॉर्मल|normal)[।.]?$/.test(text);
  const result = {};
  if (month) result.month = value(month[1]);
  if (weight) result.weight = value(weight[1]);
  if (pressure) result.bp = `${value(pressure[1])}/${value(pressure[2])}`;
  else if (normal) result.bp = 'सामान्य';
  return result;
}

export function invalidMeasurement(field, measurement) {
  if (measurement == null || measurement === '') return false;
  if (field === 'month') return !Number.isInteger(measurement) || measurement < 1 || measurement > 9;
  if (field === 'weight') return !Number.isFinite(measurement) || measurement < 0.5 || measurement > 120;
  if (field === 'bp' && measurement !== 'सामान्य') {
    const [systolic, diastolic] = measurement.split('/').map(Number);
    return !Number.isInteger(systolic) || systolic < 60 || systolic > 250 || !Number.isInteger(diastolic) || diastolic <= 0 || diastolic >= systolic;
  }
  return false;
}

export function parseVisit(raw, now = new Date()) {
  const text = normalize(raw);
  const category = '(?:गर्भवती|गर्भवति|garbhvati|garbhwati|pregnant|नवजात|newborn|बच्चा|बच्ची|child|अन्य|other)';
  const withoutPrefix = text.replace(new RegExp(`^${category}${end}[,，।\\s]+`, 'u'), '');
  const name = withoutPrefix.split(new RegExp(`[,，।]|\\s+(?=(?:${number}\\s*(?:महीन|mahine))|${category}${end}|(?:का|की|के)\\s+(?:बी\\s*पी|bp|व(?:ज़|ज)न|weight)|(?:बी\\s*पी|bp|व(?:ज़|ज)न|weight|आयरन|iron|अगली|अगला)${end})`, 'u'))[0].trim();
  const hasBoundary = withoutPrefix !== text || name !== text;
  return {
    name: hasBoundary && /^[\p{L}\p{M} .'-]{2,80}$/u.test(name) ? name : '', category: categoryOf(text),
    date: visitDate(text.split(/अगली\s+(?:मुलाकात|विजिट|visit)|अगला\s+दौरा|agli\s+visit|next visit/).at(-1), now),
    ...visitMeasurements(raw),
    medicine: /आयरन|आइरन|iron/.test(text) && !/(?:नहीं दी|nahi di|not given)/.test(text) ? 'आयरन' : '',
    raw,
  };
}

export function dueThisWeek(records, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + (7 - now.getDay()) % 7);
  const upcoming = records.filter(record => record.date >= dateKey(now)).sort((a, b) => a.date.localeCompare(b.date));
  return { due: upcoming.filter(record => record.date <= dateKey(end)), next: upcoming.find(record => record.date > dateKey(end)) };
}
