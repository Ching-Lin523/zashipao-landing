import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { RoomServiceClient, TrackSource, DataPacket_Kind } from 'livekit-server-sdk';
import { HOST_MUTE_TOPIC } from '@/lib/roomAudio';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function POST(request: NextRequest) {
  const bearer = request.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) return reply({ error: 'AUTH_REQUIRED' }, 401);
  let input;
  try { input = await request.json(); } catch { return reply({ error: 'INVALID_REQUEST' }, 400); }
  if (!input || typeof input.sessionId !== 'string' || !uuid.test(input.sessionId) || !['one', 'all'].includes(input.action) || (input.action === 'one' && (typeof input.targetId !== 'string' || !uuid.test(input.targetId)))) return reply({ error: 'INVALID_REQUEST' }, 400);
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      global: { headers: { Authorization: bearer } }, auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await db.auth.getUser(bearer.slice(7));
    if (authError || !user) return reply({ error: 'AUTH_REQUIRED' }, 401);
    // The existing RPC checks booking, participation and room access using auth.uid().
    const { data: room, error } = await db.rpc('get_session_room', { p_session_id: input.sessionId });
    if (error || !room || room.room_kind !== 'hosted' || room.host_id !== user.id || room.finished_at || !Number.isFinite(Date.parse(room.server_time)) || !Number.isFinite(Date.parse(room.ends_at)) || Date.parse(room.server_time) >= Date.parse(room.ends_at)) return reply({ error: 'HOST_REQUIRED' }, 403);
    if (input.targetId === user.id) return reply({ error: 'INVALID_TARGET' }, 400);
    const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
    if (!url || !key || !secret) return reply({ error: 'VIDEO_NOT_CONFIGURED' }, 503);
    const service = new RoomServiceClient(url.replace(/^wss:/, 'https:'), key, secret);
    const roomName = `session-${input.sessionId}`;
    // Require the authorized host to be connected to this room as well.
    const participants = await service.listParticipants(roomName);
    if (!participants.some(p => p.identity === user.id && p.state === 2)) return reply({ error: 'HOST_NOT_CONNECTED' }, 403);
    const targets = participants.filter(p => p.identity !== user.id && (input.action === 'all' || p.identity === input.targetId));
    if (input.action === 'one' && !targets.length) return reply({ error: 'PARTICIPANT_LEFT' }, 409);
    let failed = 0, notificationFailed = 0, muted = 0;
    await Promise.all(targets.map(async participant => {
      let changed = false;
      for (const track of participant.tracks) {
        if (track.source !== TrackSource.MICROPHONE || track.muted) continue;
        try { await service.mutePublishedTrack(roomName, participant.identity, track.sid, true); changed = true; muted++; }
        catch { failed++; }
      }
      if (changed) {
        try {
          await service.sendData(roomName, new TextEncoder().encode(JSON.stringify({ type: 'host-muted', sessionId: input.sessionId })), DataPacket_Kind.RELIABLE, { destinationIdentities: [participant.identity], topic: HOST_MUTE_TOPIC });
        } catch { notificationFailed++; }
      }
    }));
    return reply({ muted, failed, notificationFailed }, failed ? 502 : 200);
  } catch { return reply({ error: 'MUTE_UNAVAILABLE' }, 503); }
}
