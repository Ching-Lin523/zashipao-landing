const trustPoints = [
  {
    "label": "隨時加入",
    "detail": "可以提前預約，也可以臨時起意。\n只要還有空位，開場後也歡迎加入。"
  },
  {
    "label": "自在相處",
    "detail": "共做時各自專心，結束後想聊幾句，\n或是直接下線，都可以。"
  },
  {
    "label": "換你開房",
    "detail": "累積參加 5 場，每場實際參與至少 40 分鐘，\n就能發起自己的場次。"
  }
];

export function TrustSection() {
  return (
    <section id="guidelines" className="bg-[#244D3D] px-[6%] py-16 text-white max-[720px]:py-12" aria-labelledby="trust-title">
      <div className="mx-auto grid max-w-6xl grid-cols-[.8fr_1.2fr] gap-16 max-[900px]:grid-cols-1 max-[900px]:gap-9">
        <div>
          <p className="mb-4 text-sm font-bold text-[#F4C9B9]">店內須知</p>
          <h2 id="trust-title" className="landing-heading">
            小小一間房，<br />最多坐五個人。
          </h2>
          <p className="mt-5 max-w-[430px] text-base leading-[1.85] [text-wrap:pretty] text-white/80">
            你可以偶爾路過，也可以每個星期都來。<br />想安靜做點自己的事，隨時歡迎。
          </p>
        </div>
        <div className="border-t border-white/25">
          {trustPoints.map((point, index) => (
            <div className="grid grid-cols-[32px_110px_1fr] gap-4 border-b border-white/25 py-5 max-[560px]:grid-cols-[36px_1fr]" key={point.label}>
              <span className="text-sm font-black text-[#F4C9B9]">0{index + 1}</span>
              <strong className="text-base">{point.label}</strong>
              <span className="whitespace-pre-line text-base leading-[1.85] [text-wrap:pretty] text-white/80 max-[560px]:col-start-2">{point.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
