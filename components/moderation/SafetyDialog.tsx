'use client';
import { ReactNode, useEffect, useId, useRef } from 'react';
import styles from '../HostingEligibilityDialog.module.css';
export function SafetyDialog({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),id=useId();
 useEffect(()=>{
  const el=ref.current!,previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow,padding=document.body.style.paddingRight;
  document.body.style.paddingRight=`${parseFloat(getComputedStyle(document.body).paddingRight)+(window.innerWidth-document.documentElement.clientWidth)}px`;document.body.style.overflow='hidden';
  el.showModal();heading.current?.focus({preventScroll:true});
  return()=>{el.close();document.body.style.overflow=overflow;document.body.style.paddingRight=padding;if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[]);
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[title]);
 return <dialog ref={ref} aria-labelledby={id} aria-modal="true" className={styles.dialog} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}>
 <button className={styles.close} aria-label="關閉視窗" onClick={onClose}>×</button><h2 id={id} ref={heading} tabIndex={-1} className="pr-8 text-[22px] font-bold leading-snug outline-none">{title}</h2>{children}</dialog>;
}
