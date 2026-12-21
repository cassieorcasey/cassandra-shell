import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { Icon } from '../components/ui/Icon';
import { WorkerStatusPill, type WorkerState } from '../components/ui/WorkerStatusPill';
import { ISLAND_RESERVED_DESKTOP } from '../hooks/useViewport';
import type { HomeLang } from '../lib/homeCopy';
import { getLabCopy } from './labCopy';
import { clampDrag, resizeBounds, type Rect, type ResizeEdge } from './windows';

const EDGES: ResizeEdge[] = ['e', 'w', 's', 'se', 'sw'];
type Gesture = { kind: 'move' | ResizeEdge; id: number; x0: number; y0: number; px: number; py: number; start: Rect; last: Rect; raf: number };

export const WIN_OPEN_MS = 280;
const WIN_MIN_MS = 260;
const WIN_CLOSE_MS = 220;
const WIN_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const FADE_MS = 120;
const SPLASH_OUT = { delay: 220, duration: 180 };

function toDockTransform(from: Rect, to: Rect, stageX: number): { transform: string } {
  const sx = Math.max(0.04, to.w / Math.max(1, from.w));
  const sy = Math.max(0.04, to.h / Math.max(1, from.h));
  return { transform: `translate(${to.x + stageX - from.x}px, ${to.y - from.y}px) scale(${sx}, ${sy})` };
}

interface Props {
  id: string;
  winKey?: number;
  title: string;
  lang?: HomeLang;
  icon: React.ReactNode;
  titleIcon?: React.ReactNode;
  workerStatus?: WorkerState;
  onRetryWorker?: () => void;
  minimized?: boolean;
  onMinimize?: () => void;
  rect: Rect;
  origin: Rect | null;
  stageX: number;
  reduced: boolean;
  inert: boolean;
  closing: boolean;
  onClose: () => void;
  onExited: () => void;
  focusClose?: boolean;
  z: number;
  vp: { w: number; h: number };
  movable: boolean;
  onFront: () => void;
  onBounds: (r: Rect) => void;
  children: React.ReactNode;
}

export function ToolWindow({
  id,
  winKey,
  title,
  lang = 'en',
  icon,
  titleIcon,
  workerStatus,
  onRetryWorker,
  minimized = false,
  onMinimize,
  rect,
  origin,
  stageX,
  reduced,
  inert,
  closing,
  onClose,
  onExited,
  focusClose = true,
  z,
  vp,
  movable,
  onFront,
  onBounds,
  children,
}: Props) {
  const winCopy = getLabCopy(lang).window;
  const elRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const splashRef = useRef<HTMLDivElement>(null);
  const prevMinRef = useRef(minimized);
  const minAnimRef = useRef<Animation | null>(null);

  const playOpen = useEffectEvent(() => {
    const el = elRef.current!;
    if (focusClose) closeRef.current?.focus({ preventScroll: true });
    const splash = splashRef.current!;
    if (reduced || !origin) {
      splash.hidden = true;
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
      return;
    }
    el.style.transformOrigin = '0 0';
    const a = el.animate(
      [
        { opacity: 0.2, ...toDockTransform(rect, origin, stageX) },
        { opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
      ],
      { duration: WIN_OPEN_MS, easing: WIN_EASE },
    );
    a.onfinish = () => {
      el.style.transformOrigin = '';
    };
    const icon = splash.firstElementChild;
    if (icon && document.documentElement.dataset.perf !== 'lite') {
      icon.animate([{ transform: 'scale(0.7)' }, { transform: 'scale(1)' }], { duration: WIN_OPEN_MS, easing: WIN_EASE });
    }
    const out = splash.animate([{ opacity: 1 }, { opacity: 0 }], { ...SPLASH_OUT, easing: 'ease-out', fill: 'forwards' });
    out.onfinish = () => {
      splash.hidden = true;
      out.cancel();
    };
  });

  useLayoutEffect(() => {
    playOpen();
  }, []);

  const syncMinimize = useEffectEvent((nextMin: boolean) => {
    const prev = prevMinRef.current;
    prevMinRef.current = nextMin;
    if (prev === nextMin || closing) return;

    const el = elRef.current!;
    minAnimRef.current?.cancel();
    minAnimRef.current = null;
    const clearInline = () => {
      el.style.visibility = '';
      el.style.opacity = '';
      el.style.pointerEvents = '';
      el.style.transform = '';
      el.style.transformOrigin = '';
    };

    if (nextMin) {
      const targetEl =
        (winKey !== undefined ? document.querySelector(`[data-dock-win="${winKey}"]`) : null) ??
        document.querySelector('.tools-dock');
      const tr = targetEl?.getBoundingClientRect();
      const target: Rect | null = tr && tr.width > 0 ? { x: tr.left, y: tr.top, w: tr.width, h: tr.height } : null;

      el.style.visibility = 'visible';
      el.style.opacity = '1';
      el.style.pointerEvents = 'none';
      el.style.transform = 'none';

      let done = false;
      let anim: Animation | null = null;
      const finish = () => {
        if (done) return;
        done = true;
        minAnimRef.current = null;
        clearInline();
        anim?.cancel();
      };

      anim = reduced
        ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
        : (() => {
            if (target) {
              el.style.transformOrigin = '0 0';
              return el.animate(
                [
                  { opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
                  { opacity: 0, ...toDockTransform(rect, target, stageX) },
                ],
                { duration: WIN_MIN_MS, easing: WIN_EASE, fill: 'forwards' },
              );
            }
            el.style.transformOrigin = '50% 100%';
            return el.animate(
              [
                { opacity: 1, transform: 'translateY(0px) scale(1)' },
                { opacity: 0, transform: 'translateY(28px) scale(0.82)' },
              ],
              { duration: WIN_MIN_MS, easing: WIN_EASE, fill: 'forwards' },
            );
          })();
      minAnimRef.current = anim;
      anim.onfinish = finish;
      const t = window.setTimeout(finish, (reduced ? FADE_MS : WIN_MIN_MS) + 250);
      return () => {
        window.clearTimeout(t);
      };
    }

    clearInline();
    if (reduced) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
      return;
    }
    if (origin) {
      el.style.transformOrigin = '0 0';
      const anim = el.animate(
        [
          { opacity: 0.25, ...toDockTransform(rect, origin, stageX) },
          { opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
        ],
        { duration: WIN_OPEN_MS, easing: WIN_EASE },
      );
      minAnimRef.current = anim;
      anim.onfinish = () => {
        if (minAnimRef.current === anim) minAnimRef.current = null;
        el.style.transformOrigin = '';
      };
      return;
    }
    el.style.transformOrigin = '50% 100%';
    const anim = el.animate(
      [
        { opacity: 0.25, transform: 'translateY(28px) scale(0.82)' },
        { opacity: 1, transform: 'translateY(0px) scale(1)' },
      ],
      { duration: WIN_OPEN_MS, easing: WIN_EASE },
    );
    minAnimRef.current = anim;
    anim.onfinish = () => {
      if (minAnimRef.current === anim) minAnimRef.current = null;
      el.style.transformOrigin = '';
    };
  });

  useLayoutEffect(() => {
    return syncMinimize(minimized);
  }, [minimized]);

  const notifyExited = useEffectEvent(onExited);

  // Fallback bila main thread sibuk dan onfinish WAAPI tertunda.
  useEffect(() => {
    if (!closing) return;
    const el = elRef.current!;
    minAnimRef.current?.cancel();
    minAnimRef.current = null;
    el.getAnimations().forEach((a) => a.cancel());
    el.style.visibility = '';
    el.style.opacity = '';
    el.style.pointerEvents = '';
    el.style.transform = '';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      notifyExited();
    };
    el.style.transformOrigin = '50% 50%';
    const a = reduced
      ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
      : el.animate(
          [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(0.85)' },
          ],
          { duration: WIN_CLOSE_MS, easing: WIN_EASE, fill: 'forwards' },
        );
    a.onfinish = finish;
    const t = window.setTimeout(finish, (reduced ? FADE_MS : WIN_CLOSE_MS) + 250);
    return () => window.clearTimeout(t);
  }, [closing, reduced]);

  const gesture = useRef<Gesture | null>(null);
  const place = (r: Rect) => {
    const st = elRef.current!.style;
    st.left = `${r.x}px`;
    st.top = `${r.y}px`;
    st.width = `${r.w}px`;
    st.height = `${r.h}px`;
  };
  const step = (g: Gesture) => {
    const dx = g.px - g.x0;
    const dy = g.py - g.y0;
    g.last = g.kind === 'move' ? clampDrag({ ...g.start, x: g.start.x + dx, y: g.start.y + dy }, vp, ISLAND_RESERVED_DESKTOP) : resizeBounds(g.start, g.kind, dx, dy);
    place(g.last);
  };
  const begin = (kind: Gesture['kind']) => (e: React.PointerEvent<HTMLElement>) => {
    if (!movable || closing || e.button !== 0) return;
    if (kind === 'move' && (e.target as Element).closest('button, select')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind, id: e.pointerId, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, start: rect, last: rect, raf: 0 };
    elRef.current!.classList.add('is-dragging');
  };
  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    g.px = e.clientX;
    g.py = e.clientY;
    if (!g.raf)
      g.raf = requestAnimationFrame(() => {
        g.raf = 0;
        step(g);
      });
  };
  const end = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    cancelAnimationFrame(g.raf);
    step(g);
    elRef.current!.classList.remove('is-dragging');
    if (g.last.x !== g.start.x || g.last.y !== g.start.y || g.last.w !== g.start.w || g.last.h !== g.start.h) onBounds(g.last);
  };
  const track = { onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };

  const cls = ['tool-window', closing ? 'is-closing' : '', minimized ? 'is-minimized' : ''].filter(Boolean).join(' ');

  return (
    <section
      ref={elRef}
      className={cls}
      data-win={id}
      role="dialog"
      aria-label={title}
      aria-hidden={minimized || undefined}
      inert={inert || closing || minimized}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: z }}
      onPointerDownCapture={onFront}
    >
      <header className={movable ? 'tw-head is-movable' : 'tw-head'} onPointerDown={begin('move')} {...track}>
        <div className="tw-head-left">
          {(workerStatus === 'loading' || workerStatus === 'error') && (
            <WorkerStatusPill status={workerStatus} lang={lang} onRetry={onRetryWorker} />
          )}
        </div>

        <div className="tw-title-pill">
          {titleIcon && <span className="tw-head-icon" aria-hidden>{titleIcon}</span>}
          <span className="tw-title" lang={lang}>
            {title}
          </span>
        </div>

        <div className="tw-head-controls">
          {onMinimize && (
            <button
              type="button"
              className="tw-icon-btn"
              onClick={onMinimize}
              aria-label={winCopy.minimize(title)}
              title={winCopy.minimizeTitle}
            >
              <span aria-hidden>−</span>
            </button>
          )}
          <button ref={closeRef} type="button" className="tw-close" onClick={onClose} aria-label={winCopy.close(title)} title={winCopy.closeTitle}>
            <Icon name="close" size={16} />
          </button>
        </div>
      </header>
      <div className="tw-body">
        {children}
        {/* di atas isi (isolation lokal di .tw-body), dilepas setelah memudar */}
        <div ref={splashRef} className="tw-splash" aria-hidden>
          {icon}
        </div>
      </div>
      {movable && EDGES.map((edge) => <span key={edge} className="tw-rz" data-edge={edge} aria-hidden onPointerDown={begin(edge)} {...track} />)}
    </section>
  );
}
