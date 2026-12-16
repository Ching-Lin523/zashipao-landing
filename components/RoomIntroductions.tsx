import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { landingTopics } from '@/lib/landingTopics';
import styles from './RoomIntroductions.module.css';

// Bound the visible ink, keeping the original illustration files untouched.
const artwork = {
  life: { width: 480, height: 320, x: 58, y: 22, inkWidth: 357, inkHeight: 272 },
  learning: { width: 480, height: 320, x: 36, y: 25, inkWidth: 412, inkHeight: 279 },
  work: { width: 480, height: 320, x: 56, y: 33, inkWidth: 375, inkHeight: 254 },
};
const descriptions = {
  life: '整理房間、記帳，或是把下趟旅行的行程安排好。',
  learning: '讀幾頁書、練練日文，繼續上那堂買了半年的線上課程。',
  work: '修改履歷、準備面試，或是利用下班時間做自己的專案。',
};

const endings = { life: '旅行的行程安排好。', learning: '半年的線上課程。', work: '做自己的專案。' };

export function RoomIntroductions() {
  return <section id="rooms" className="bg-paper px-[6%] py-16" aria-labelledby="room-introduction-title">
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
                  <Image unoptimized src={`/illustrations/topic-${topic.id}-pen.webp`} alt="" width={art.width} height={art.height} className={styles.artImage}/>
                </div>
              </div>
              <h3 className={styles.title}>{topic.title}</h3>
            </div>
            <p className={styles.description}>{descriptions[topic.id].slice(0, -endings[topic.id].length)}<span className={styles.ending}>{endings[topic.id]}</span></p>
            <Link href={`/?topic=${topic.id}#sessions`} aria-label={`查看${topic.title}場次`} className={styles.cta}>查看場次 ↗</Link>
          </article>;
        })}
      </div>
    </div>
  </section>;
}
