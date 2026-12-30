import { serviceDb } from './server';
export async function deliverModerationEmail() {
  const { RESEND_API_KEY: key, MODERATION_NOTIFICATION_EMAIL: to, MODERATION_EMAIL_FROM: from } = process.env;
  if (process.env.MODERATION_EMAIL_ENABLED !== 'true' || !key || !to || !from) return { enabled: false, processed: 0 };
  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '');
  if (site.protocol !== 'https:' || site.username || site.password) throw new Error('INVALID_SITE_URL');
  const db = serviceDb();
  const { data: job, error } = await db.rpc('claim_moderation_email', { p_from: from, p_to: to, p_site: site.origin });
  if (error) throw error;
  if (!job) return { processed: 0 };
  let provider: string | null = null, problem: string | null = null;
  try {
    const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `moderation/${job.delivery_id}` }, body: JSON.stringify(job.payload), signal: AbortSignal.timeout(10000) });
    const result = await response.json();
    if (response.ok && typeof result.id === 'string') provider = result.id;
    else problem = `PROVIDER_${response.status}`;
  } catch { problem = 'PROVIDER_UNCERTAIN'; }
  const ack = await db.rpc('finish_moderation_email', { p_report: job.report_id, p_lease: job.lease_id, p_provider: provider, p_error: problem });
  if (ack.error || ack.data !== true) throw new Error('ACK_FAILED');
  return { processed: 1, accepted: !!provider };
}
