import { NextRequest } from 'next/server';
import { authenticated, body, failure, reply, serviceDb, videoService } from '@/lib/moderation/server';
import { validReport } from '@/lib/moderation/shared';
import { deliverModerationEmail } from '@/lib/moderation/email';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest) {
  try {
    const { db, user } = await authenticated(request);
    const input = await body(request);
    if (!validReport(input) || input.targetId === user.id) return reply({ error: 'INVALID_REPORT' }, 400);
    // A single server-side ACTIVE snapshot proves concurrent presence; never trust client presence.
    // Completed webhook intervals are an independent fallback if someone has already left.
    try {
      const peers = await videoService().listParticipants(`session-${input.sessionId}`);
      if ([user.id,input.targetId].every(id => peers.some(p => p.identity === id && p.state === 2))) {
        await serviceDb().rpc('record_moderation_copresence', { p_session: input.sessionId, p_a: user.id, p_b: input.targetId });
      }
    } catch { /* SQL still requires authoritative evidence and fails closed. */ }
    const { data, error } = await db.rpc('submit_report', { p_request: input.requestId, p_session: input.sessionId, p_target: input.targetId, p_category: input.category, p_description: input.description });
    if (error) throw error;
    // Committed outbox survives mail failure. No participant data or private descriptions in email.
    try { await deliverModerationEmail(); } catch { /* Worker retries committed job. */ }
    return reply(data, 201);
  } catch (e) { return failure(e); }
}
