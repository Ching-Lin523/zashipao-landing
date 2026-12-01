import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: NextRequest) {
  const secret = process.env.HOSTING_NOTIFICATION_SECRET;
  if (!secret) return reply({ error: 'NOT_CONFIGURED' }, 503);
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get('authorization') ?? '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return reply({ error: 'UNAUTHORIZED' }, 401);
  const key = process.env.RESEND_API_KEY, from = process.env.HOSTING_EMAIL_FROM;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.HOSTING_EMAIL_ENABLED !== 'true' || !key || !from || !url || !adminKey) return reply({ error: 'NOT_CONFIGURED' }, 503);
  let site: URL;
  try {
    site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '');
    if (site.protocol !== 'https:' || site.username || site.password) throw new Error();
  } catch { return reply({ error: 'INVALID_SITE_URL' }, 503); }
  const text = `恭喜你，已經完成五次至少 40 分鐘的共做。謝謝你一次次願意開始。\n\n現在，你也可以開一場雜事房：選擇由系統引導的安靜房，或由你帶領開場與收尾的主持房。\n\n開一場雜事房：${new URL('/sessions/new', site).href}\n\n雜事房`;
  const db = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: job, error } = await db.rpc('claim_hosting_email', {
      p_template: { from, subject: '你已經可以開一場雜事房了', text },
    });
    if (error) return reply({ error: 'CLAIM_FAILED' }, 503);
    if (!job) return reply({ processed: 0 });
    let id: string | null = null, failure: string | null = null, permanent = false;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
          'Idempotency-Key': `hosting-unlocked/${job.delivery_id}` },
        body: JSON.stringify(job.payload), signal: AbortSignal.timeout(15000),
      });
      const body = await response.json();
      if (response.ok && typeof body.id === 'string' && body.id) id = body.id;
      else {
        failure = `PROVIDER_${response.status}`;
        permanent = response.status >= 400 && response.status < 500
          && ![408, 429].includes(response.status)
          && !(response.status === 409 && body.name === 'concurrent_idempotent_requests');
      }
    } catch { failure = 'PROVIDER_UNCERTAIN'; }
    const finished = await db.rpc('finish_hosting_email', { p_user_id: job.user_id, p_lease_id: job.lease_id,
      p_message_id: id, p_error: failure, p_permanent: permanent });
    if (finished.error || finished.data !== true) return reply({ error: 'ACK_FAILED' }, 503);
    return reply({ processed: 1, accepted: !!id, needsReview: permanent }, failure ? 503 : 200);
  } catch { return reply({ error: 'WORKER_FAILED' }, 503); }
}
