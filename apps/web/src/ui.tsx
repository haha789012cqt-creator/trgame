import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export const vars = (v: Record<`--${string}`, string | number>) => v as unknown as CSSProperties;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const WIDE = '(min-width:1000px)';
/** 与样式里的 999px 断点一致：桌面三栏，手机单栏 */
export function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const q = matchMedia(WIDE), sync = () => setWide(q.matches);
    sync();
    q.addEventListener('change', sync);
    return () => q.removeEventListener('change', sync);
  }, []);
  return wide;
}

export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      {children}
    </dialog>
  );
}

const HOLD_MS = 950;

/** 不能反悔的操作：按住约一秒。键盘按住空格或回车同样有效 */
export function HoldButton({ children, disabled, onDone }: { children: ReactNode; disabled?: boolean; onDone: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const raf = useRef(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const paint = (p: number) => ref.current?.style.setProperty('--p', String(p));
  const stop = () => { cancelAnimationFrame(raf.current); raf.current = 0; paint(0); };
  const start = () => {
    if (raf.current || disabled) return;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / HOLD_MS));
      paint(p);
      if (p < 1) { raf.current = requestAnimationFrame(step); return; }
      raf.current = 0;
      done.current();
    };
    raf.current = requestAnimationFrame(step);
  };
  const isKey = (k: string) => k === 'Enter' || k === ' ';
  return (
    <button
      ref={ref} type="button" className="btn hold" disabled={disabled}
      onPointerDown={e => { if (e.button === 0) start(); }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
      onContextMenu={e => e.preventDefault()}
      // 读屏软件只会触发一次点击，没有按住的过程
      onClick={e => { if (e.nativeEvent.detail === 0 && !disabled) done.current(); }}
      onKeyDown={e => { if (isKey(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={e => { if (isKey(e.key)) { e.preventDefault(); stop(); } }}
    >
      <span>{children}</span>
    </button>
  );
}
