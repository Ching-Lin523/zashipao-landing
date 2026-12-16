const taskExamples = [
  "整理房間", "學義大利文", "更新履歷", "挑一張餐桌", "寫小說", "備份照片", "準備面試", "規劃北海道之旅", "記帳", "畫水彩", "做自己的網站", "取消訂閱", "讀一本書", "研究新食譜", "整理衣櫃", "練習英文", "剪旅行影片", "寫企劃", "預約牙醫", "研究咖啡豆", "上線上課程", "整理電腦桌面", "替小店取名字", "挑生日禮物", "寫日記", "整理去年拍的照片", "準備考試", "學一首新歌", "安排行程", "做自己的副業"
];

export function Ticker() {
  return (
    <div className="relative overflow-hidden bg-ink py-3.5 pr-14 text-white">
      <input id="ticker-paused" type="checkbox" className="peer sr-only" aria-label="暫停或播放待辦跑馬燈" />
      <div className="flex w-max animate-tick [animation-duration:170s] peer-checked:[animation-play-state:paused]">
        {[false, true].map((duplicate) => (
          <div className="flex" aria-hidden={duplicate || undefined} key={String(duplicate)}>
            {taskExamples.map((item) => (
              <span className="flex shrink-0 items-center gap-3 px-10 text-sm text-white/80" key={item}>
                <span className="size-1.5 rounded-full bg-[#FF5A36]" aria-hidden="true" />
                {item}
              </span>
            ))}
          </div>
        ))}
      </div>
      <label
        htmlFor="ticker-paused"
        className="ticker-toggle absolute right-2 top-1/2 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center border border-white/35 bg-ink text-sm text-white transition hover:border-white/70 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white motion-reduce:transition-none"
        title="暫停或播放待辦跑馬燈"
      />
    </div>
  );
}
