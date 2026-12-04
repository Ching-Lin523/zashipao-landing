'use client';
import { useRef, useState } from 'react';

export function LeaveRoomButton({ onLeave, preview = false, disabled = false }: { onLeave: () => Promise<void> | void; preview?: boolean; disabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <>
    <button type="button" disabled={disabled} className="room-leave order-last ml-auto inline-flex items-center justify-center gap-2 min-h-11 self-end rounded-lg bg-coral px-6 py-2 text-sm font-bold text-ink hover:opacity-90" onClick={() => { setError(''); dialog.current?.showModal(); }}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5"><path d="M9 5H5v14h4M14 8l4 4-4 4M9 12h9" /></svg>離開</button>
    <dialog ref={dialog} aria-labelledby="leave-room-title" onCancel={event => { if (busy) event.preventDefault(); }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-paper p-6 text-ink shadow-xl backdrop:bg-black/50">
      <h2 id="leave-room-title" className="text-2xl font-black">確認離開房間？</h2>
      <p className="mt-4 text-sm leading-7 text-muted">離開後會回到可預約場次。</p>
      <p className="mt-2 text-xs leading-6 text-muted">場次結束前都能再加入。</p>
      {preview && <p className="mt-2 text-xs text-muted">這是介面預覽，不會影響真實場次。</p>}
      {error && <p role="alert" className="mt-3 text-sm text-terracotta">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <button autoFocus type="button" disabled={busy} className="min-h-11 rounded-lg border border-border px-5 text-sm" onClick={() => dialog.current?.close()}>繼續專注</button>
        <button type="button" disabled={busy} className="min-h-11 rounded-lg bg-coral px-5 text-sm font-bold text-ink disabled:opacity-50" onClick={async () => {
          if (busy) return;
          setBusy(true);
          try { await onLeave(); dialog.current?.close(); }
          catch { setError('暫時無法離開，請再試一次。'); }
          finally { setBusy(false); }
        }}>{busy ? '離開中…' : '確認離開'}</button>
      </div>
    </dialog>
  </>;
}
