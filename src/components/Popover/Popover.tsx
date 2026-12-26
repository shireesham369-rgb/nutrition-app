import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useBackStep } from '../shared/backStep.ts';
import styles from './Popover.module.css';

export interface PopoverProps {
  /** Accessible name, e.g. "Choose a date". */
  label: string;
  /** The control that opened it. It keeps working, and gets focus back. */
  anchor: RefObject<HTMLElement | null>;
  /** The element that gets focus when it opens, as a selector. */
  initialFocus: string;
  onClose: () => void;
  /** Called instead of showing it when this screen has too little room: show a Bottom Sheet instead. */
  onNoRoom: () => void;
  /** Height it can still grow by while open, in px. */
  growth?: number;
  children: ReactNode;
}

/** Seven 44 px columns, its padding and the page margins. */
const MIN_WIDTH = 360;
/** Above 150% text, a panel over the page gets crowded. */
const MAX_TEXT_SCALE = 1.5;
const EDGE = 8;

/**
 * A panel right below a control, over the page and without a dimmed backdrop (code-only, from the page's card
 * surface). Its parent is positioned. A tap outside only closes it, so nothing underneath opens by accident.
 * Escape, Back and moving on with Tab close it too.
 */
export function Popover({ label, anchor, initialFocus, onClose, onNoRoom, growth = 0, children }: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState(false);
  const calls = useRef({ onClose, onNoRoom, growth });
  calls.current = { onClose, onNoRoom, growth };

  const close = () => {
    anchor.current?.focus({ preventScroll: true });
    calls.current.onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useLayoutEffect(() => {
    const fits = () => {
      const box = panel.current!;
      const text = parseFloat(getComputedStyle(document.documentElement).fontSize || '16') / 16;
      return window.innerWidth >= MIN_WIDTH && text <= MAX_TEXT_SCALE && box.scrollWidth <= box.clientWidth && box.getBoundingClientRect().bottom + calls.current.growth + EDGE <= window.innerHeight;
    };
    if (!fits()) {
      calls.current.onNoRoom();
      return;
    }
    setPlaced(true);
    // A turned phone can take the room away. Opening it again then uses the sheet.
    const onResize = () => !fits() && closeRef.current();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useBackStep(placed, close, useId());

  useEffect(() => {
    if (!placed) return;
    panel.current?.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });
    const inside = (t: EventTarget | null) => t instanceof Node && (panel.current?.contains(t) || anchor.current?.contains(t));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeRef.current();
    };
    const onClick = (e: MouseEvent) => {
      // A control inside can be gone by now, such as a day of the month before.
      if (e.target instanceof Node && e.target.isConnected && !inside(e.target)) closeRef.current();
    };
    // Tab moved focus on to another control, which keeps it. A tap is left to its click, above: closing already
    // when the finger goes down would take the history step away while the tapped control changes the address.
    let tapping = false;
    const onPointer = () => (tapping = true);
    const onTab = () => (tapping = false);
    const onFocus = (e: FocusEvent) => {
      if (!tapping && !inside(e.target)) calls.current.onClose();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onTab, true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onTab, true);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
      document.removeEventListener('focusin', onFocus);
    };
  }, [placed, anchor, initialFocus]);

  return (
    <>
      {/* The handler is what makes iPhones send a click for a tap on an empty area. */}
      <div className={styles.outside} data-testid="popover-outside" aria-hidden="true" onClick={close} />
      <div ref={panel} role="dialog" aria-label={label} className={styles.panel}>
        {children}
      </div>
    </>
  );
}
