export function guidedRoomsEnabled() {
  return process.env.GUIDED_ROOMS_ENABLED === 'true' || process.env.VERCEL_ENV === 'preview';
}
