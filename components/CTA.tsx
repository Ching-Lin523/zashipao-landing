import { LandingActions } from "./LandingActions";

export function CTA() {
  return (
    <section className="border-t border-border bg-paper px-[6%] py-20 text-ink max-[720px]:py-14">
      <div className="mx-auto flex max-w-6xl items-end justify-between gap-14 max-[800px]:block">
        <div>
          <p className="mb-5 text-sm font-bold text-forest">下次見</p>
          <h2 className="max-w-[780px] font-sans landing-heading">
            下次上線，<br />來雜事房坐坐
          </h2>
        </div>
        <div className="max-w-[340px] shrink-0 max-[800px]:mt-10">
          <p className="mb-7 text-base leading-[1.75] text-ink/70">
            找個合適的時間，帶一件想做的事來。
          </p>
          <LandingActions footer />
          <div className="mt-4 text-sm text-ink/70">不用下載，打開瀏覽器就能參加。</div>
        </div>
      </div>
    </section>
  );
}
