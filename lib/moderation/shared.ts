export const categories = {
  nudity: '不當影像或裸露', sexual: '性騷擾或不當性言語', harassment: '騷擾、霸凌或歧視',
  disruption: '刻意干擾房間秩序', recording: '未經同意錄影、截圖或散布內容', spam: '廣告、推銷或詐騙',
  underage: '疑似未滿 18 歲', threat: '人身安全威脅', other: '其他',
} as const;
export const severityFor = { nudity: 'P0', sexual: 'P0', threat: 'P0', harassment: 'P1', recording: 'P1', spam: 'P1', underage: 'P1', disruption: 'P2', other: 'P3' } as const;
export const actions = { no_violation: '無違規', insufficient: '證據不足', reminder: '一般提醒', warning: '正式警告', investigation: '調查期間暫時限制帳號', suspend_1: '暫時停權 1 天', suspend_7: '暫時停權 7 天', suspend_30: '暫時停權 30 天', permanent: '永久停權', revoke: '解除限制或停權' } as const;
export const statuses = { pending: '待審核', in_review: '處理中', resolved: '已結案' } as const;
export const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const dangerous = (action: string) => ['investigation', 'suspend_1', 'suspend_7', 'suspend_30', 'permanent'].includes(action);
export function validReport(input: unknown): input is { requestId: string; sessionId: string; targetId: string; category: keyof typeof categories; description: string } {
  if (!input || typeof input !== 'object') return false;
  const x = input as Record<string, unknown>;
  return ['requestId', 'sessionId', 'targetId'].every(k => typeof x[k] === 'string' && uuid.test(x[k] as string))
    && typeof x.category === 'string' && Object.hasOwn(categories, x.category)
    && typeof x.description === 'string' && Array.from(x.description).length <= 500
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x.description)
    && (x.category !== 'other' || x.description.trim().length > 0);
}
