import Image from 'next/image';
import type { CSSProperties } from 'react';
import { landingTopics } from '@/lib/landingTopics';
import styles from './RoomIntroductions.module.css';

// Bound the visible ink, keeping the original illustration files untouched.
const artwork = {
  general: { width: 1536, height: 1024, x: 230, y: 50, inkWidth: 1090, inkHeight: 950 },
  life: { width: 480, height: 320, x: 58, y: 22, inkWidth: 357, inkHeight: 272 },
  learning: { width: 480, height: 320, x: 36, y: 25, inkWidth: 412, inkHeight: 279 },
  work: { width: 480, height: 320, x: 56, y: 33, inkWidth: 375, inkHeight: 254 },
};
export function RoomIntroductions() {
  return <>
    <section id="rooms" className="bg-paper px-[6%] py-16" aria-labelledby="room-introduction-title">
      <div className="mx-auto max-w-6xl">
        <div className={styles.intro}>
          <div>
            <p className="mb-5 text-sm font-bold text-forest">房間介紹</p>
            <h2 id="room-introduction-title" className="landing-heading">歡迎光臨，<br/>今天想做點什麼？</h2>
          </div>
          <div className={styles.invitation}>
            <p>那些該做的、想做的，還有一直說改天再做的，都歡迎帶來。</p>
          </div>
        </div>
        <div className={styles.categories}>
          {landingTopics.map(topic => {
            const art = artwork[topic.id];
            const crop = {
              '--art-ratio': `${art.inkWidth} / ${art.inkHeight}`,
              '--image-width': `${art.width / art.inkWidth * 100}%`,
              '--image-left': `${-art.x / art.inkWidth * 100}%`,
              '--image-top': `${-art.y / art.inkHeight * 100}%`,
            } as CSSProperties;
            return <article key={topic.id} className={styles.category}>
              <div className={styles.categoryHeading}>
                <div className={styles.artSlot} aria-hidden="true">
                  <div className={styles.artCrop} style={crop}>
                    <Image unoptimized src={`/illustrations/topic-${topic.id}-pen.${topic.id === 'general' ? 'png' : 'webp'}`} alt="" width={art.width} height={art.height} className={styles.artImage}/>
                  </div>
                </div>
                <h3 className={styles.title}>{topic.title}</h3>
              </div>
              <p className={styles.description}>{topic.description}</p>
            </article>;
          })}
        </div>
      </div>
    </section>

    <section className="bg-cream-d px-[6%] py-16" aria-labelledby="room-kinds-title">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2 lg:grid-cols-[.85fr_1fr_1fr] lg:gap-16">
        <div className="md:col-span-2 lg:col-span-1">
          <p className="mb-5 text-sm font-bold text-forest">房型介紹</p>
          <h2 id="room-kinds-title" className="landing-heading">兩種房間</h2>
          <p className="mt-5 text-base leading-[1.85] text-muted">想不想開口，自己決定。</p>
        </div>
        <div>
          <p className="mb-5 text-sm font-black text-terracotta">01</p>
          <h3 className="text-2xl font-black text-forest">安靜房</h3>
          <p className="mt-4 text-base leading-[1.85] text-muted">用文字打聲招呼，跟著系統提示，各自做事。</p>
        </div>
        <div>
          <p className="mb-5 text-sm font-black text-terracotta">02</p>
          <h3 className="text-2xl font-black text-forest">主持房</h3>
          <p className="mt-4 text-base leading-[1.85] text-muted">由開房者帶大家簡單開場和收尾，中間一樣各自專心。</p>
        </div>
      </div>
    </section>
  </>;
}
