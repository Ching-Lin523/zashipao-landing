'use client';
export const roomTopics = [
  { title: '各自做事', description: '不限內容，帶著任何想完成的事都可以。' },
  { title: '生活雜事', description: '整理、家事、繳費，或其他拖著沒處理的事。' },
  { title: '學習充電', description: '閱讀、念書、練習，或培養習慣。' },
  { title: '工作推進', description: '處理工作、寫報告、履歷，或個人專案。' },
] as const;
export function RoomTopicPicker({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  return <fieldset className="grid gap-3">
    <legend className="mb-2 font-bold">幫這場選一個名稱</legend>
    {roomTopics.map(topic => <label key={topic.title} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${value === topic.title ? 'border-forest bg-cream' : 'border-border bg-paper'}`}>
      <input type="radio" name="room-topic" value={topic.title} checked={value === topic.title} onChange={() => onChange(topic.title)} className="mt-1 accent-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest" required />
      <span><span className="block font-semibold text-ink">{topic.title}</span><span className="mt-1 block text-sm leading-6 text-muted">{topic.description}</span></span>
    </label>)}
    <p className="text-sm text-muted">房間名稱只是本場方向，不限制你實際做的事情。</p>
  </fieldset>;
}
