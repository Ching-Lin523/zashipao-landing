'use client';
import { useState } from 'react';
const questions = [
  {
    "question": "參加有年齡限制嗎？",
    "answer": "有。目前雜事房僅開放年滿 18 歲的使用者參加。"
  },
  {
    "question": "一定要開鏡頭或聊天嗎？",
    "answer": "不用。鏡頭可以自由開關，麥克風進房時預設關閉。開場時簡單打聲招呼，接下來就可以安靜做自己的事。結束時想留下來聊幾句，或是直接下線，都可以。"
  },
  {
    "question": "一定要提前預約嗎？",
    "answer": "不用。只要場次還沒結束、房間還有空位，隨時都歡迎加入。如果已經預約，開場前 5 分鐘就能進入等候區。"
  },
  {
    "question": "一場多久？一定要待到最後嗎？",
    "answer": "每場最多 5 人，共做時間為 50 分鐘（含開場），最後還有 5 分鐘可以自由交流。你可以依照自己的時間提早離開，事情沒做完也沒關係，下次再接著做就好。"
  },
  {
    "question": "其他人會看到我的待辦清單嗎？",
    "answer": "不會。你的個人待辦清單、預約時填寫的待辦事項和歷史紀錄，都不會顯示給其他房友。大家只會看到你的顯示名稱、你開啟的視訊畫面，以及你主動分享的內容。"
  },
  {
    "question": "我也可以自己開房嗎？",
    "answer": "當然可以。累積參加 5 場，每場實際參與至少 40 分鐘，就能取得開房資格。提前預約或臨時加入都算。\n\n你可以在「可預約場次」頁面點選「＋ 開房間」，查看目前的累積進度。取得資格後，就能挑個喜歡的時間，邀大家一起來坐坐。"
  },
  {
    "question": "參加需要付費嗎？",
    "answer": "目前雜事房正在試營運，歡迎免費參加。"
  }
];
export function FAQ() {
  const [opened, setOpened] = useState<Record<number, boolean>>({});
  return <section id="faq" className="border-t border-border bg-cream px-[6%] py-16"><div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[.8fr_1.2fr] lg:gap-16">
    <div><p className="mb-5 text-sm font-bold text-forest">常見問題</p><h2 className="landing-heading">進門之前，<br/><span className="whitespace-nowrap">有事想問？</span></h2></div>
    <div className="border-t border-ink/25">{questions.map((item, index) => <details key={item.question} className="group border-b border-ink/25" onToggle={event => { const open = event.currentTarget.open; setOpened(value => ({ ...value, [index]: open })); }}>
      <summary aria-expanded={!!opened[index]} aria-controls={`faq-answer-${index}`} className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-bold [&::-webkit-details-marker]:hidden"><span className="[text-wrap:pretty]">{String(index + 1).padStart(2, '0')}　{item.question}</span><span className="shrink-0 text-2xl font-normal text-terracotta transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true">+</span></summary>
      <p id={`faq-answer-${index}`} className="whitespace-pre-line pb-6 pr-6 text-base leading-[1.85] [text-wrap:pretty] text-muted">{item.answer}</p>
    </details>)}</div>
  </div></section>;
}
