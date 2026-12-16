'use client';
export const roomTopics = [
  { title: '生活大小事', description: '整理收納、繳費、做家事，或畫畫、手作，留點時間給自己。' },
  { title: '學習與習慣', description: '唸書、準備考試、閱讀、學語言、運動。' },
  { title: '工作與求職', description: '處理工作、寫報告、改履歷、找工作、準備面試。' },
] as const;
export function RoomTopicPicker({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  return <fieldset className="grid gap-3">
    <legend className="mb-2 font-bold">這場想一起做什麼？</legend>
    {roomTopics.map(topic => <label key={topic.title} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${value === topic.title ? 'border-forest bg-cream' : 'border-border bg-paper'}`}>
      <input type="radio" name="room-topic" value={topic.title} checked={value === topic.title} onChange={() => onChange(topic.title)} className="mt-1 accent-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest" required />
      <span><span className="block font-semibold text-ink">{topic.title}</span><span className="mt-1 block text-sm leading-6 text-muted">{topic.description}</span></span>
    </label>)}
    <p className="text-sm text-muted">選好的主題會成為場次名稱。主題供參考，也歡迎帶其他想完成的事。</p>
  </fieldset>;
}
