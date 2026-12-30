import { NextRequest, NextResponse } from 'next/server';
import { WebhookReceiver, RoomServiceClient } from 'livekit-server-sdk';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reply = (status: number) => new NextResponse(null, { status });

export async function POST(request: NextRequest) {
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.ATTENDANCE_WEBHOOK_ENABLED !== 'true' || !key || !secret || !url || !adminKey) {
    return reply(503);
  }
  let event;
  try {
    // Verify the signature AND raw-body checksum before trusting any event fields.
    event = await new WebhookReceiver(key, secret).receive(
      await request.text(), request.headers.get('authorization') ?? undefined,
    );
  } catch { return reply(401); }
  if (!['participant_joined', 'participant_left'].includes(event.event)) return reply(204);
  const sessionId = event.room?.name.replace(/^session-/, '');
  if (!event.room?.name.startsWith('session-') || !sessionId || !uuid.test(sessionId)) return reply(204);
  const userId = event.participant?.identity;
  const seconds = Number(event.createdAt);
  if (!event.id || !event.room.sid || !event.participant?.sid || !userId || !uuid.test(userId)
    || !Number.isSafeInteger(seconds) || seconds <= 0 || seconds > Date.now() / 1000 + 300) return reply(400);
  try {
    const db = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await db.rpc('record_attendance_event', {
      p_event_id: event.id, p_event_type: event.event, p_session_id: sessionId,
      p_user_id: userId, p_room_sid: event.room.sid, p_participant_sid: event.participant.sid,
      p_occurred_at: new Date(seconds * 1000).toISOString(),
    });
    if (!error && event.event === 'participant_joined') {
      const restriction = await db.rpc('account_restriction', { p_user: userId });
      if (restriction.error) return reply(503);
      if (restriction.data) {
        const mediaUrl = process.env.LIVEKIT_URL;
        if (!mediaUrl) return reply(503);
        await new RoomServiceClient(mediaUrl.replace(/^wss:/, 'https:'), key, secret).removeParticipant(event.room.name, userId);
      }
    }
    // A failed transaction must remain retryable. Do not log identities or payloads.
    return reply(error ? 503 : 204);
  } catch { return reply(503); }
}
