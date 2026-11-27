/** Formatting helpers. Server timestamps are naive UTC ISO strings. */

export function parseServerDate(value) {
  if (!value) return null;
  const hasZone = /[zZ]|[+-]\d\d:?\d\d$/.test(value);
  return new Date(hasZone ? value : `${value}Z`);
}

export function formatDateTime(value) {
  const d = parseServerDate(value);
  if (!d) return '—';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatDate(value) {
  const d = parseServerDate(value);
  return d ? d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
}

const UNITS = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

export function relativeTime(value) {
  const d = parseServerDate(value);
  if (!d) return '';
  const diff = d.getTime() - Date.now();
  const rtf = new Intl.RelativeTimeFormat([], { numeric: 'auto' });
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return 'just now';
}

/** "Due in 3 days" / "Closed 2 days ago" with an urgency level for styling. */
export function dueInfo(dueDate) {
  const d = parseServerDate(dueDate);
  if (!d) return { label: 'No due date', tone: 'neutral' };
  const hoursLeft = (d.getTime() - Date.now()) / 3_600_000;
  if (hoursLeft < 0) return { label: `Closed ${relativeTime(dueDate)}`, tone: 'muted' };
  if (hoursLeft < 48) return { label: `Due ${relativeTime(dueDate)}`, tone: 'urgent' };
  return { label: `Due ${formatDate(dueDate)}`, tone: 'neutral' };
}

export function formatScore(score) {
  if (score === null || score === undefined) return '—';
  return Number.isInteger(score) ? String(score) : score.toFixed(1).replace(/\.0$/, '');
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Tone used to colour a percentage consistently across the UI. */
export function scoreTone(percentage) {
  if (percentage === null || percentage === undefined) return 'neutral';
  if (percentage >= 85) return 'good';
  if (percentage >= 70) return 'ok';
  return 'low';
}
