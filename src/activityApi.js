// Reads the append-only audit trail. Staff may read it; nobody can change or delete a row.
import { supabase } from './supabase';

export const ACTIVITY_PAGE_SIZE = 25;
const COLUMNS = 'id, at, actor, action, table_name, row_id, details';

function applyFilters(query, { from, to, category, actor, search }) {
  if (from) query = query.gte('at', from);
  if (to) query = query.lt('at', to);
  if (category) query = query.like('action', `${category}.%`);
  if (actor === 'none') query = query.is('actor', null); else if (actor) query = query.eq('actor', actor);
  // Only plain letters, digits and a few separators reach the pattern, so it cannot widen the match.
  const term = String(search || '').trim().replace(/[^\p{L}\p{N}._-]/gu, '');
  if (term) query = query.or(`action.ilike.%${term}%,row_id.ilike.%${term}%`);
  return query;
}

/** One page, newest first: { rows, total }. */
export async function fetchActivity({ page = 1, pageSize = ACTIVITY_PAGE_SIZE, ...filters } = {}) {
  const start = (page - 1) * pageSize;
  const { data, error, count } = await applyFilters(supabase.from('audit_events').select(COLUMNS, { count: 'exact' }), filters)
    .order('at', { ascending: false }).order('id', { ascending: false }).range(start, start + pageSize - 1);
  if (error) throw new Error('Log aktiviti tidak dapat dimuatkan.');
  return { rows: data || [], total: count ?? 0 };
}

/** Everything that matches (for export), capped so one click cannot pull the whole table. */
export async function fetchActivityForExport({ limit = 5000, ...filters } = {}) {
  const { data, error } = await applyFilters(supabase.from('audit_events').select(COLUMNS), filters)
    .order('at', { ascending: false }).order('id', { ascending: false }).limit(limit);
  if (error) throw new Error('Log aktiviti tidak dapat dieksport.');
  return data || [];
}
