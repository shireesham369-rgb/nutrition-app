import { useEffect, useRef } from 'react';

// Sheets that close together (a question and the sheet under it) take their history steps away in one move:
// Safari runs only one of two history.back() calls made at the same moment, which would leave a step behind.
let closing: string[] = [];
function removeStep(marker: string, idx: number | undefined) {
  closing.push(marker);
  if (closing.length > 1) return;
  queueMicrotask(() => {
    const markers = closing;
    closing = [];
    const now = window.history.state as { idx?: number; sheet?: string } | null;
    if (!now || now.idx !== idx) return;
    if (!now.sheet || !markers.includes(now.sheet)) {
      // Replaced in place: step back, then put the new address on the entry underneath.
      const url = window.location.href;
      window.addEventListener(
        'popstate',
        () => {
          window.history.replaceState(window.history.state, '', url);
          window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
        },
        { once: true },
      );
    }
    window.history.go(-markers.length);
  });
}

/**
 * Runs `next` once a sheet that is being closed has taken its history step away. Opening another screen before
 * that would leave the step behind it, and Back would then need an extra press.
 */
export function afterSheetStep(next: () => void) {
  if ((window.history.state as { sheet?: string } | null)?.sheet) window.addEventListener('popstate', next, { once: true });
  else next();
}

/**
 * The phone's Back button closes an open sheet or popover first: it adds one history step with the same
 * address. Closing it another way removes that step again. If a choice in it replaced the address meanwhile
 * (a new date or meal), the step is removed and the new address is kept. If the app moved to another screen,
 * the step is left alone.
 */
export function useBackStep(open: boolean, onClose: () => void, id: string) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const marker = `sheet-${id}`;
    const base = (window.history.state as { idx?: number } | null) ?? null;
    window.history.pushState({ ...base, sheet: marker }, '');
    let popped = false;
    const onPop = () => {
      // A sheet opened on top of this one was closed: this sheet's own step is current again, so it stays.
      if ((window.history.state as { sheet?: string } | null)?.sheet === marker) return;
      popped = true;
      close.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (popped) return;
      removeStep(marker, base?.idx);
    };
  }, [open, id]);
}
