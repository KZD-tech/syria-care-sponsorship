// Admin-editable wording of the system's WhatsApp messages (table message_templates; saved only by the super admin through RPCs).
import { supabase } from './supabase';

/** { [key]: { body, updated_at, updated_by } } for messages that have been customised. */
export async function loadMessageTemplates() {
  const { data, error } = await supabase.from('message_templates').select('key, body, updated_at, updated_by');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data || []).map(r => [r.key, r]));
}

export async function saveMessageTemplate(key, body) {
  const { error } = await supabase.rpc('message_template_save', { p_key: key, p_body: body });
  if (error) throw new Error(error.message);
}

export async function resetMessageTemplate(key) {
  const { error } = await supabase.rpc('message_template_reset', { p_key: key });
  if (error) throw new Error(error.message);
}
