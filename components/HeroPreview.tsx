'use client';

import { useEffect, useRef } from 'react';
import styles from './HeroPreview.module.css';

export function Illustration({ asset, className = '' }: { asset: string; className?: string }) {
  const image = useRef<HTMLImageElement>(null);
  const played = useRef(false);
  const fadeIn = () => {
    const element = image.current;
    if (!element || played.current || !element.currentSrc.includes('/hero-preview/')) return;
    played.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 4000,
      easing: 'ease-in-out',
      iterations: 1,
    });
  };
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth > 0) fadeIn();
  }, []);
  const height = asset === 'v3-shop' ? 813 : asset === 'pen-shop' ? 788 : 801;
  return <picture className={`${styles.art} ${className}`}>
    <source media="(min-width: 1024px)" srcSet={`/hero-preview/${asset}-600.webp 600w, /hero-preview/${asset}-1200.webp 1200w`} sizes="(min-width: 1440px) 520px, 42vw" />
    {/* Empty mobile fallback avoids downloading hidden illustrations. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={image} onLoad={fadeIn} src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='3' height='2'/%3E" alt="" width="1200" height={height} decoding="async" />
  </picture>;
}
