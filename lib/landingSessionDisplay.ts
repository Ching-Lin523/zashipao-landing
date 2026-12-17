const cities: Record<string, string> = {
  'America/Los_Angeles': '洛杉磯', 'America/New_York': '紐約',
  'America/Chicago': '芝加哥', 'America/Denver': '丹佛',
  'Asia/Taipei': '台北', 'Asia/Tokyo': '東京', 'Asia/Hong_Kong': '香港',
  'Asia/Singapore': '新加坡', 'Europe/London': '倫敦',
  'Europe/Paris': '巴黎', 'Australia/Sydney': '雪梨', 'UTC': 'UTC',
};
export function landingTimeZoneLabel(timeZone: string, isManual: boolean) {
  const canonical = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  const city = cities[canonical] ?? canonical.split('/').pop()!.replaceAll('_', ' ');
  return isManual ? `以下時間以${city}時間顯示` : `以下皆為你的當地時間（${city}）`;
}
