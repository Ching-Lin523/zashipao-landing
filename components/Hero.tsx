import styles from './HeroPreview.module.css';
import { Illustration } from './HeroPreview';
import { LandingActions } from './LandingActions';
export function Hero() {
  return <section className="relative isolate overflow-hidden bg-paper px-[5%] pb-20 pt-16 max-[720px]:py-12">
    <div className={`mx-auto max-w-[1120px] text-center ${styles.split}`}>
    <div>
      <p className={`${styles.eyebrow} mb-5 flex items-center justify-center gap-2 text-sm font-bold text-forest`}><span className="h-2 w-2 bg-terracotta" aria-hidden="true"/>線上共做空間</p>
      <h1 className="font-serif text-[clamp(4.25rem,8vw,7.4rem)] font-black leading-none">雜事房</h1>
      <p className={`${styles.tagline} landing-tagline mt-7 font-black`}><span className="mr-2 inline-flex size-[.8em] items-center justify-center rounded-sm bg-terracotta-lt align-middle text-[.5em] text-terracotta" aria-hidden="true">✓</span>一場各忙各的聚會。<span className="ml-2 inline-flex size-[.8em] items-center justify-center rounded-full bg-forest-lt align-middle text-[.5em] text-forest" aria-hidden="true">◷</span></p>
      <div className={`${styles.description} mx-auto mt-8 max-w-[820px] sm:mt-9`}>
        <p className="text-lg leading-[1.85] text-muted sm:text-xl">帶一件想做的事來，和大家一起上線，<span className="whitespace-nowrap">各自專心 50 分鐘。</span></p>
        <p className="mt-3 text-base leading-[1.8] text-muted">每場最多 5 人。</p>
      </div>
      <div className={`${styles.actions} mt-7 flex flex-wrap items-center justify-center gap-3`}><LandingActions /></div>
    </div>
    <Illustration asset="pen-shop" className={styles.splitArt} />
    </div>
  </section>;
}
