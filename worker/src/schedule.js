// Two reminders, never three. Both are measured from the capture time, so a
// late cron run does not push the second email further out.
import { MAX_SENDS } from "./store.js";

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const REMINDER_DELAYS = [1 * HOUR, 24 * HOUR];

// step 1 -> 1 hour after capture, step 2 -> 24 hours after capture.
export function nextDue(record, now) {
  if (!record || record.stop || record.boughtAt) return null;
  const sent = Array.isArray(record.sent) ? record.sent : [];
  if (sent.length >= MAX_SENDS) return null;
  const step = sent.length + 1;
  const capturedAt = Number(record.capturedAt || 0);
  if (!capturedAt) return null;
  const dueAt = capturedAt + REMINDER_DELAYS[step - 1];
  if (now < dueAt) return null;
  return { step, dueAt };
}

export function markSent(record, step, now) {
  const sent = Array.isArray(record.sent) ? record.sent.slice() : [];
  sent.push({ step, at: now });
  const next = { ...record, sent, lastSentAt: now };
  if (sent.length >= MAX_SENDS) {
    next.stop = true;
    next.stopReason = "all reminders sent";
  }
  return next;
}

export function dueRecords(records, now) {
  const out = [];
  for (const record of records || []) {
    const due = nextDue(record, now);
    if (due) out.push({ record, ...due });
  }
  return out;
}

export function describe(record, now = Date.now()) {
  const sent = (record && record.sent) || [];
  if (!record) return "no record";
  if (record.stop) return `stopped (${record.stopReason || "stop"}) after ${sent.length} emails`;
  const next = nextDue({ ...record, stop: false }, now);
  return next
    ? `email ${next.step} of ${MAX_SENDS} in ${Math.max(0, Math.round((next.dueAt - now) / 60000))} min`
    : `waiting, ${sent.length} of ${MAX_SENDS} sent`;
}
