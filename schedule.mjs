const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value) {
  if (!isoDate.test(value || '')) return null;
  const result = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(result.getTime()) && result.toISOString().slice(0, 10) === value ? result : null;
}

export function followUpDates(reference, input, { allowBefore = false } = {}) {
  const start = parseDate(reference);
  const digits = input.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966));
  const offsets = digits.split(',').map(value => value.trim());
  if (!start || offsets.length > 20 || offsets.some(value => !/^[+-]?\d{1,3}$/.test(value) || Math.abs(Number(value)) > 365 || (!allowBefore && Number(value) < 0))) return [];
  return [...new Set(offsets.map(Number))].sort((a,b) => a-b).map(days => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  });
}

const stamp = date => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

export function reminderCalendar(records, tasks, time, now = new Date()) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return { count: 0, text: '' };
  const dates = [...new Set([...records, ...tasks].filter(row => !row.done && row.kind !== 'incentive').map(row => row.date))].sort();
  const events = [];
  let count = 0;
  const description = 'DESCRIPTION:आशा साथी खोलें।';
  for (const date of dates) {
    if (!parseDate(date)) continue;
    const start = new Date(`${date}T${time}:00`);
    if (start <= now) continue;
    count += 1;
    events.push('BEGIN:VEVENT', `UID:asha-saathi-${date}@asha-saathi.local`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, 'DURATION:PT5M',
      'SUMMARY:आशा साथी रिमाइंडर', description, 'CLASS:PRIVATE',
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', description, 'END:VALARM', 'END:VEVENT');
  }
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asha Saathi//Visit reminders//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n');
  return { count, text };
}
