const weekdays = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const words = ['एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस'];
const number = '[0-9]+|एक|दो|तीन|चार|पांच|पाँच|छह|छः|सात|आठ|नौ|दस';

export function normalize(text) {
  return text.toLowerCase().normalize('NFC').replace(/[०-९]/g, digit => '०१२३४५६७८९'.indexOf(digit)).trim();
}

function value(word) {
  return Number(word) || words.indexOf(word.replace('पांच', 'पाँच').replace('छः', 'छह')) + 1;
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
  const relative = text.match(new RegExp(`(${number})\\s*(दिन|हफ्ते|हफ़्ते|सप्ताह|hafte|din)\\s*(?:के\\s+)?(?:बाद|baad)`));
  const weekday = weekdays.findIndex(day => text.includes(day));
  let days;
  if (relative) days = value(relative[1]) * (/दिन|din/.test(relative[2]) ? 1 : 7);
  else if (/परसों|parson/.test(text)) days = 2;
  else if (/(?:^|\s)(?:कल|kal)(?=$|[\s।,.])/.test(text)) days = 1;
  else if (/आज|\baaj\b/.test(text)) days = 0;
  else if (weekday >= 0) days = (weekday - now.getDay() + 7) % 7;
  if (days === undefined || days > 365) return '';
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

export function parseVisit(raw, now = new Date()) {
  const text = normalize(raw);
  const name = raw.split(/[,，।]|\s+(?=(?:(?:[०-९0-9]+|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|das|saat)\s+)?(?:महीन|mahine|गर्भ|garbh|pregnant|नवजात|newborn|बच्च|child|अन्य|other))/i)[0].trim();
  const month = text.match(new RegExp(`(${number}|saat)\\s*(?:महीन|mahine)`));
  return {
    name: name !== raw.trim() ? name : '', category: categoryOf(text),
    date: visitDate(text.split(/अगली|अगला|agli|agla|next visit/).at(-1), now),
    month: month ? (month[1] === 'saat' ? 7 : value(month[1])) : null,
    bp: text.match(/(?:बी\s*पी|bp)\s*(\d{2,3}\s*(?:\/|बटा)\s*\d{2,3}|सामान्य|नॉर्मल|normal)/)?.[1] ?? '',
    weight: text.match(new RegExp(`(\\d+(?:\\.\\d+)?|${number})\\s*(?:किलो|केजी|kg|kilo)`))?.[1] ?? '',
    medicine: /आयरन|आइरन|iron/.test(text) && !/(?:नहीं दी|nahi di|not given)/.test(text) ? 'आयरन' : '',
    raw,
  };
}

export function dueThisWeek(records, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + (7 - now.getDay()) % 7);
  return records.filter(record => record.date >= dateKey(now) && record.date <= dateKey(end))
    .sort((a, b) => a.date.localeCompare(b.date));
}
