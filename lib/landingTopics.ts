// URL filter keys remain stable; legacy room titles are matched without changing stored data.
export const landingTopics = [
  { id: 'general', title: '各自做事', description: '不限內容，帶著任何想完成的事都可以。' },
  { id: 'life', title: '生活雜事', description: '整理、家事、繳費，或其他拖著沒處理的事。' },
  { id: 'learning', title: '學習充電', description: '閱讀、念書、練習，或培養習慣。' },
  { id: 'work', title: '工作推進', description: '處理工作、寫報告、履歷，或個人專案。' },
] as const;
export function landingTopic(title: string) {
  const aliases: Record<string, string> = { '生活大小事': '生活雜事', '學習與習慣': '學習充電', '工作與求職': '工作推進' };
  const normalized = aliases[title.trim()] ?? title.trim();
  return landingTopics.find(topic => topic.title === normalized);
}
