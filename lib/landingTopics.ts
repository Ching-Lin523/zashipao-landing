// Existing rooms store their topic as a title, not a category foreign key.
// These keys are URL filters only; legacy titles keep their existing IDs/data.
export const landingTopics = [
  { id: 'life', title: '生活大小事', description: '整理房間、記帳、規劃旅行，把最近掛在心上的大小事處理一下。' },
  { id: 'learning', title: '學習與習慣', description: '讀書、畫畫、練日文，或是繼續上那堂買了半年的線上課程。' },
  { id: 'work', title: '工作與求職', description: '改履歷、準備面試、寫企劃，也可以留點時間給自己的副業。' },
] as const;
export function landingTopic(title: string) {
  const aliases: Record<string, string> = { '生活雜事': '生活大小事', '學習充電': '學習與習慣', '工作推進': '工作與求職' };
  const normalized = aliases[title.trim()] ?? title.trim();
  return landingTopics.find(topic => topic.title === normalized);
}
