import { FiveChairsIllustration } from './illustrations/FiveChairsIllustration';

const steps = [
  {
    "title": "約個時間",
    "description": "提前挑個適合的時段，\n或是看看現在有哪些房間可以加入。"
  },
  {
    "title": "各忙各的",
    "description": "簡單分享今天想做的事，\n接下來的時間，各自專心，不用聊天。"
  },
  {
    "title": "自由散場",
    "description": "想聊兩句就聊兩句，想先走也沒問題。\n沒做完的事，下次接著做。"
  }
];
export function ProblemSection() {
  return <section id="how" className="scroll-mt-24 border-y border-border bg-cream px-[6%] py-16">
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
      <div><p className="mb-5 text-sm font-bold text-forest">關於雜事房</p><h2 className="landing-heading">我們在網路的一角，<br/><span className="whitespace-nowrap">擺了幾張椅子。</span></h2>
        <div className="mt-6 space-y-3.5 text-base leading-[1.85] text-muted">
          <p>以前巷口的雜貨店，什麼人都會來。有人拎著空瓶來買醬油，放學的孩子蹲在冰櫃前挑冰棒。門口幾張塑膠椅，坐著幾個原本只打算來買包鹽的人。</p>
          <p>長大以後，我們也喜歡往咖啡廳跑。身邊有人翻書、有人敲著鍵盤，即使整個下午沒和誰說上幾句話，還是很喜歡待在那裡。</p>
          <p>後來發現，我們喜歡的，是身邊有人，卻又可以自在做自己的事的感覺。</p>
          <p>於是有了雜事房。以前的雜貨店，放著生活裡需要的各種東西。現在的雜事房，希望放得下生活裡想做的各種事情。</p>
          <p className="font-bold text-ink">一間房，五個位置。歡迎來坐坐。</p>
        </div>
        <FiveChairsIllustration className="mt-7" />
      </div>
      <div className="self-start border-t border-ink/25 lg:mt-5">{steps.map((step, index) => <article key={step.title} className="grid grid-cols-[38px_1fr] gap-4 border-b border-ink/25 py-8 lg:py-10"><span className="pt-1 text-sm font-bold text-terracotta">0{index+1}</span><div><h3 className="text-xl font-black">{step.title}</h3><p className="mt-3 whitespace-pre-line text-base leading-[1.85] text-muted">{step.description}</p></div></article>)}</div>
    </div>
  </section>;
}
