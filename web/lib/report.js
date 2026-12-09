// Anonymous missing-movie and missing-theater reports. Only the title, date, and
// theater are sent (plus film details the user typed in, for user-entered films).

import { REPORT_URL } from './config.js';

const sent = new Set();

export function sendReport(report) {
  if (!REPORT_URL) return;
  const key = JSON.stringify([report.kind, report.title, report.date, report.theater]);
  if (sent.has(key)) return;
  sent.add(key);
  // text/plain avoids a CORS preflight, which Apps Script doesn't answer.
  fetch(REPORT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(report),
  }).catch(() => {});
}
