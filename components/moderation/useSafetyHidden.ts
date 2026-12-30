'use client';
import { useCallback, useEffect, useState } from 'react';
export type HiddenPeers=Record<string,{video:boolean;audio:boolean}>;
export function useSafetyHidden(sessionId:string,userId:string,ended:boolean){
 const key=`room-safety:${sessionId}:${userId}`;
 const [state,setState]=useState<{key:string;peers:HiddenPeers}|null>(null);
 const [storageError,setStorageError]=useState(false);
 useEffect(()=>{let peers:HiddenPeers={};try{const parsed=JSON.parse(sessionStorage.getItem(key)||'{}');for(const [id,value] of Object.entries(parsed)){const v=value as {video?:boolean;audio?:boolean};if(v&&typeof v.video==='boolean'&&typeof v.audio==='boolean')peers[id]={video:v.video,audio:v.audio};}}catch{setStorageError(true);}setState({key,peers});},[key]);
 useEffect(()=>{if(ended){try{sessionStorage.removeItem(key);}catch{}setState({key,peers:{}});}},[key,ended]);
 const change=useCallback((id:string,value:{video:boolean;audio:boolean})=>{setState(old=>{const peers={...(old?.key===key?old.peers:{}),[id]:value};try{sessionStorage.setItem(key,JSON.stringify(peers));}catch{setStorageError(true);}return {key,peers};});},[key]);
 return {ready:state?.key===key,peers:state?.key===key?state.peers:{},change,storageError};
}
