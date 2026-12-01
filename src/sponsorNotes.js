// Internal notes and follow-ups on sponsors.
import { TODAY } from './domain';

export const NOTE_KINDS = [
  { id: 'note', label: 'Catatan' },
  { id: 'call', label: 'Panggilan telefon' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'Emel' },
  { id: 'visit', label: 'Lawatan' },
];
export const kindLabel = id => NOTE_KINDS.find(k => k.id === id)?.label || 'Catatan';

export function mapNote(row) {
  return { id: row.id, sponsorId: row.sponsor_id, kind: row.kind || 'note', body: row.body || '', followUpOn: row.follow_up_on ? String(row.follow_up_on).slice(0, 10) : '',
    doneAt: row.follow_up_done_at || '', assignedTo: row.assigned_to || '', assignedName: row.assigned_name || '', authorId: row.author_id || '', authorName: row.author_name || '', createdAt: row.created_at };
}

/** 'none' (no follow-up) | 'done' | 'overdue' | 'today' | 'upcoming' */
export function followUpState(note, today = TODAY) {
  if (!note.followUpOn) return 'none';
  if (note.doneAt) return 'done';
  if (note.followUpOn < today) return 'overdue';
  return note.followUpOn === today ? 'today' : 'upcoming';
}

/** Follow-ups that are still open, most overdue first. `mine` limits to those assigned to that user (or to nobody). */
export function openFollowUps(notes, today = TODAY, { mine = null } = {}) {
  return notes
    .filter(n => ['overdue', 'today', 'upcoming'].includes(followUpState(n, today)))
    .filter(n => !mine || !n.assignedTo || n.assignedTo === mine)
    .sort((a, b) => a.followUpOn.localeCompare(b.followUpOn));
}

export function notesBySponsor(notes) {
  const map = new Map();
  notes.forEach(n => (map.get(n.sponsorId) || map.set(n.sponsorId, []).get(n.sponsorId)).push(n));
  map.forEach(list => list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
  return map;
}

/** Validation before saving; returns a message or ''. */
export function validateNote({ body, followUpOn }, today = TODAY) {
  if (!String(body || '').trim()) return 'Tulis catatan dahulu.';
  if (String(body).length > 2000) return 'Catatan terlalu panjang (maksimum 2000 aksara).';
  if (followUpOn && !/^\d{4}-\d{2}-\d{2}$/.test(followUpOn)) return 'Tarikh susulan tidak sah.';
  if (followUpOn && followUpOn < today) return 'Tarikh susulan tidak boleh sebelum hari ini.';
  return '';
}
