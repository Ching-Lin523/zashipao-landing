export function authRedirect(value: string | null) {
  if (!value || /[\\\r\n]/.test(value)) return '/my-sessions';
  return /^\/(?:sessions(?:\/book|\/(?:waiting|room)\/[0-9a-fA-F-]{36})?|tasks|my-sessions|reset-password)(?:\?[^#]*)?$/.test(value) ? value : '/my-sessions';
}
