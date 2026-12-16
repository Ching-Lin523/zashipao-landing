'use client';
import { useEffect, useRef } from 'react';
import styles from './HostingEligibilityDialog.module.css';

export function HostingEligibilityDialog({ count, onClose, onChoose }: { count: number; onClose: () => void; onChoose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const progress = Math.max(0, Math.min(5, count));
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    const padding = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbar}px`;
    document.body.style.overflow = 'hidden';
    element.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = padding;
      previous?.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className={styles.dialog} aria-modal="true" aria-labelledby="hosting-title" aria-describedby="hosting-description"
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
      const index = controls.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.shiftKey ? (index <= 0 ? controls.length - 1 : index - 1) : (index + 1) % controls.length;
      event.preventDefault();
      controls[next]?.focus();
    }}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) { const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose(); } }}>
    <button type="button" className={styles.close} aria-label="關閉開房資格說明" onClick={onClose}>×</button>
    <p className={styles.eyebrow}>開房資格</p>
    <h2 ref={heading} tabIndex={-1} id="hosting-title" className={styles.title}>{progress === 0 ? '參加滿 5 場，就能自己開房' : progress < 5 ? `再累積 ${5-progress} 場，就能自己開房` : '正在確認你的開房資格'}</h2>
    <div className={styles.progressLabel}><span>已累積場次</span><strong>{progress} / 5 場</strong></div>
    <div className={styles.track} role="progressbar" aria-label="開房合格場次" aria-valuemin={0} aria-valuemax={5} aria-valuenow={progress}><div style={{ width: `${progress * 20}%` }}/></div>
    <p id="hosting-description" className={styles.description}>每場實際參與滿 <strong>40 分鐘</strong>，就能累積 1 場。<br/>提前預約或中途加入都算。</p>
    <button type="button" className={styles.cta} onClick={onChoose}>挑一場參加</button>
  </dialog>;
}
