import { useReducedMotion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CommandPalette } from '../app/CommandPalette';
import { ESCAPE_PRIORITY } from '../app/escapeStack';
import { useEscapeLayer } from '../app/useEscapeLayer';
import { Island } from '../components/os/Island';
import { useGlobalShortcuts } from '../hooks/useGlobalShortcuts';
import { usePerfLite } from '../hooks/usePerfLite';
import { islandReserve, MOBILE_MAX } from '../hooks/useViewport';
import { boxTransform, cancelAnimations, IDENTITY, type Box } from '../lib/flip';
import type { HomeLang } from '../lib/homeCopy';
import { parseLabTarget, readLangFromSearch, type LabOpenId } from '../lib/labLink';
import { clearExitOnRestore } from '../lib/leave';
import { ARRIVAL } from './arrival';
import { Clock } from './Clock.tsx';
import { FolderModal } from './FolderModal';
import { getLabCopy } from './labCopy';
import { installPoke } from './poke';
import { ProjectsContent } from './ProjectsContent';
import { ProjectTile } from './ProjectTile';
import {
  entriesForFolder,
  itemsForSubfolder,
  runnableById,
  type FolderEntry,
  type Runnable,
  type RunnableFolder,
  type SubfolderId,
  type WorkspaceFolder,
} from './tools';
import { ToolWindow } from './ToolWindow';
import { Wallpaper } from './Wallpaper';
import {
  clockShift,
  compactZones,
  DOCK_EASE,
  DOCK_MORPH_MS,
  DOCK_SPACE,
  DOCK_STAGGER_MS,
  EDGE,
  layoutZones,
  PHONE_EDGE,
  rectToBox,
  windowRect,
  zoneForNew,
  type Insets,
  type Rect,
} from './windows';
import { useWorkerStatus } from './workerStatusBus';
import { FolderIcon } from './WorkspaceFolderFace';

const LazyCalculatorTool = lazy(() => import('./CalculatorTool').then((m) => ({ default: m.CalculatorTool })));
const LazyChopTool = lazy(() => import('./ChopTool').then((m) => ({ default: m.ChopTool })));
const LazySiftTool = lazy(() => import('./SiftTool').then((m) => ({ default: m.SiftTool })));
const LazyIdeaVaultTool = lazy(() => import('./IdeaVaultTool').then((m) => ({ default: m.IdeaVaultTool })));
const LazyLocalKeyTool = lazy(() => import('./LocalKeyTool').then((m) => ({ default: m.LocalKeyTool })));
const LazyVertexTool = lazy(() => import('./VertexTool').then((m) => ({ default: m.VertexTool })));

type Folder = WorkspaceFolder;
type Win = { kind: 'projects' } | { kind: 'app'; id: Runnable['id'] };

const PROJECTS_SIZE = { w: 620, h: 760 };
const FOLDERS: Folder[] = ['projects', 'tools', 'models'];
const FADE_MS = 120;

const rectOf = (el: Element | null): Rect | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

const boxOf = (el: Element): Box => rectToBox(rectOf(el)!);

function flyFolders(desk: HTMLElement, dock: HTMLElement, toDock: boolean, reduced: boolean) {
  const deskCard = (k: Folder) => desk.querySelector<HTMLElement>(`.tools-folder[data-folder="${k}"] .tools-folder-card`);
  const dockCard = (k: Folder) => dock.querySelector<HTMLElement>(`.dock-item[data-folder="${k}"] .tools-folder-card`);
  const pairs = FOLDERS.map((k) => (toDock ? { from: deskCard(k), to: dockCard(k) } : { from: dockCard(k), to: deskCard(k) }));
  const folders = desk.querySelector<HTMLElement>('.tools-folders');
  const labels = [...desk.querySelectorAll<HTMLElement>('.tools-folder-label')];
  const bg = dock.querySelector<HTMLElement>('.dock-bg');
  // kotak asal diukur dulu, sebelum animasi apa pun dibatalkan
  const fromBoxes = pairs.map((p) => (p.from ? boxOf(p.from) : null));
  for (const el of [...pairs.flatMap((p) => [p.from, p.to]), ...labels, folders, bg, dock]) if (el) cancelAnimations(el);

  if (reduced) {
    if (toDock) dock.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
    else if (folders) folders.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
    return;
  }
  pairs.forEach((p, i) => {
    const from = fromBoxes[i];
    if (!p.to || !from) return;
    p.to.style.transformOrigin = '0 0';
    const a = p.to.animate([{ transform: boxTransform(boxOf(p.to), from) }, { transform: IDENTITY }], {
      duration: DOCK_MORPH_MS,
      delay: i * DOCK_STAGGER_MS,
      easing: DOCK_EASE,
      fill: 'backwards',
    });
    a.onfinish = () => {
      p.to!.style.transformOrigin = '';
    };
  });
  if (toDock) {
    bg?.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 120, easing: DOCK_EASE, fill: 'backwards' });
  } else {
    bg?.animate(
      [
        { visibility: 'visible', opacity: 1 },
        { visibility: 'visible', opacity: 0 },
      ],
      { duration: 200, easing: 'ease-out' },
    );
    desk.querySelectorAll('.tools-folder-label').forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 160, easing: 'ease-out', fill: 'backwards' }));
  }
}

function readViewport() {
  const probe = document.getElementById('tools-safe');
  const cs = probe ? getComputedStyle(probe) : null;
  return {
    w: window.innerWidth,
    h: window.innerHeight,
    insets: { top: cs ? parseFloat(cs.paddingTop) || 0 : 0, bottom: cs ? parseFloat(cs.paddingBottom) || 0 : 0 },
  };
}
function useViewport() {
  const [vp, setVp] = useState(readViewport);
  useEffect(() => {
    const on = () => setVp(readViewport());
    on(); // probe baru terpasang setelah render pertama
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

interface PlacedWin {
  key: number;
  win: Win;
  origin: Rect | null;
  closing: boolean;
  minimized: boolean;
  presetId?: string;
  resetKey: number;
  z: number;
  custom: Rect | null;
  zone: number;
  frozen?: Rect;
}
type Layout = { vp: { w: number; h: number; insets: Insets }; mobile: boolean };
interface Desk {
  ws: PlacedWin[];
  cur: number;
}

function normalize(d: Desk, mobile: boolean, follow?: number): Desk {
  const visible = d.ws.filter((w) => !w.closing && !w.minimized);
  const followIdx = follow === undefined ? undefined : visible.findIndex((w) => w.key === follow);
  const z = compactZones(visible.map((w) => w.zone), d.cur, mobile, followIdx !== undefined && followIdx >= 0 ? followIdx : undefined);
  const byKey = new Map(visible.map((w, i) => [w.key, z.zones[i]] as const));
  return { ws: d.ws.map((w) => (byKey.has(w.key) ? { ...w, zone: byKey.get(w.key)! } : w)), cur: z.current };
}

const sizeOf = (w: Win) => (w.kind === 'app' ? runnableById(w.id).size : PROJECTS_SIZE);

function placeWins(ws: PlacedWin[], { vp, mobile }: Layout): { rects: Map<number, Rect>; shift: number } {
  const open = ws.filter((w) => !w.closing && !w.minimized);
  const zones = compactZones(open.map((w) => w.zone), 0, mobile).zones;
  const { rects: auto, shift } = layoutZones(vp, open.map((w) => sizeOf(w.win)), zones, mobile, vp.insets);
  const out = new Map<number, Rect>();
  open.forEach((w, i) => out.set(w.key, (!mobile && shift === 0 && w.custom) || auto[i]));
  for (const w of ws) {
    if (w.closing || w.minimized) out.set(w.key, w.frozen ?? windowRect(vp, sizeOf(w.win), mobile, vp.insets));
  }
  return { rects: out, shift };
}

function shut(ws: PlacedWin[], key: number, layout: Layout): PlacedWin[] {
  const { rects } = placeWins(ws, layout);
  return ws.map((w) => (w.key === key && !w.closing ? { ...w, closing: true, frozen: rects.get(w.key) } : w));
}

const ARRIVE_VARS = {
  '--arrive-clock': `${ARRIVAL.clockDelay}ms`,
  '--arrive-folder': `${ARRIVAL.folderDelay}ms`,
  '--arrive-folder-2': `${ARRIVAL.folderDelay + ARRIVAL.folderStagger}ms`,
  '--arrive-folder-3': `${ARRIVAL.folderDelay + 2 * ARRIVAL.folderStagger}ms`,
  '--arrive-rise': `${ARRIVAL.riseMs}ms`,
} as React.CSSProperties;

export function ToolsDesktop() {
  const reduced = !!useReducedMotion();
  const lite = usePerfLite();
  const [lang, setLang] = useState<HomeLang>(() => readLangFromSearch(window.location.search));
  const labCopy = getLabCopy(lang);
  const handleChangeLang = useCallback((next: HomeLang) => {
    setLang(next);
    const url = new URL(window.location.href);
    if (next === 'id') url.searchParams.set('lang', 'id');
    else url.searchParams.delete('lang');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const raw = useViewport();
  const mobile = raw.w <= MOBILE_MAX;
  // Sisakan ruang .island lewat insets.top karena windowRect/layoutZones menambahkan EDGE.
  const vp = useMemo(
    () => ({ ...raw, insets: { ...raw.insets, top: raw.insets.top + islandReserve(mobile) - (mobile ? PHONE_EDGE : EDGE) } }),
    [raw, mobile],
  );
  const [initialTarget] = useState(() => parseLabTarget(window.location.search));

  // Urutan DOM tetap berdasarkan urutan buka agar pointer capture seretan tidak putus saat z berubah.
  const [desk, setDesk] = useState<Desk>(() => {
    const target = initialTarget.open;
    if (target) {
      const initialWin: Win = target === 'projects' ? { kind: 'projects' } : { kind: 'app', id: target };
      return {
        ws: [
          {
            key: 1,
            win: initialWin,
            origin: null,
            closing: false,
            minimized: false,
            presetId: initialTarget.preset,
            resetKey: 0,
            z: 1,
            custom: null,
            zone: 0,
          },
        ],
        cur: 0,
      };
    }
    if (initialTarget.folder === 'projects') {
      return {
        ws: [{ key: 1, win: { kind: 'projects' }, origin: null, closing: false, minimized: false, resetKey: 0, z: 1, custom: null, zone: 0 }],
        cur: 0,
      };
    }
    return { ws: [], cur: 0 };
  });

  const wins = desk.ws;
  const setWins = useCallback((f: (ws: PlacedWin[]) => PlacedWin[]) => setDesk((d) => ({ ...d, ws: f(d.ws) })), []);
  const seq = useRef(desk.ws.length);
  const zSeq = useRef(desk.ws.length);
  const live = useMemo(() => wins.filter((w) => !w.closing), [wins]);
  const visible = useMemo(() => live.filter((w) => !w.minimized), [live]);
  const minimizedWins = live.filter((w) => w.minimized);
  const front = visible.reduce<(typeof visible)[number] | null>((a, w) => (!a || w.z > a.z ? w : a), null);
  const win = front?.win ?? null;
  const hasAnyLive = live.length > 0;

  const [folder, setFolder] = useState<{
    kind: RunnableFolder;
    sub: SubfolderId | null;
    originEl: HTMLElement;
    closing: false | 'card' | 'fade';
    below?: boolean;
  } | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteTriggerRef = useRef<HTMLElement | null>(null);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    const target = paletteTriggerRef.current;
    window.requestAnimationFrame(() => target?.focus());
  }, []);

  const togglePalette = useCallback(() => {
    setPaletteOpen((prev) => {
      if (prev) {
        const target = paletteTriggerRef.current;
        window.requestAnimationFrame(() => target?.focus());
        return false;
      }
      paletteTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      return true;
    });
  }, []);

  useEffect(() => {
    if (initialTarget.open || initialTarget.folder || initialTarget.preset) {
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch {
      }
    }
    const f = initialTarget.folder;
    if (!f || f === 'projects' || initialTarget.open) return;
    const targetKind: RunnableFolder = f === 'media' ? 'tools' : f;
    const sub: SubfolderId | null = f === 'media' ? 'media' : null;
    const frame = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`.tools-folder[data-folder="${targetKind}"]`);
      if (el) {
        setFolder({ kind: targetKind, sub, originEl: el, closing: false });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialTarget]);

  const returnTo = useRef<Folder | null>(null);
  const lastModalKind = useRef<RunnableFolder>('tools');
  const picked = useRef<Runnable['id'] | null>(null);

  const sameWin = (a: Win, b: Win) => a.kind === b.kind && (a.kind === 'projects' || (b.kind === 'app' && a.id === b.id));
  const historyGuard = useRef(false);
  const ignorePop = useRef(false);
  const fromPop = useRef(false);

  const ensureHistoryGuard = useCallback(() => {
    if (!mobile || historyGuard.current) return;
    try {
      window.history.pushState({ toolsWindow: true }, '');
      historyGuard.current = true;
    } catch {
    }
  }, [mobile]);

  const openWin = useCallback(
    (next: Win, origin: Rect | null, presetId?: string) => {
      setDesk((d0) => {
        const z = ++zSeq.current;
        const same = d0.ws.find((w) => !w.closing && sameWin(w.win, next));
        if (same) {
          const restored = d0.ws.map((w) => {
            if (w.key !== same.key) return w;
            const changedPreset = presetId && presetId !== w.presetId;
            return {
              ...w,
              minimized: false,
              z,
              presetId: presetId ?? w.presetId,
              resetKey: changedPreset ? w.resetKey + 1 : w.resetKey,
            };
          });
          const d = normalize({ ...d0, ws: restored }, mobile, same.key);
          return d;
        }
        const d = normalize(d0, mobile);
        const vis = d.ws.filter((w) => !w.closing && !w.minimized);
        const zone = zoneForNew(vis.map((w) => w.zone), d.cur, mobile);
        return {
          ws: [
            ...d.ws,
            {
              key: ++seq.current,
              win: next,
              origin,
              closing: false,
              minimized: false,
              presetId,
              resetKey: 0,
              z,
              custom: null,
              zone,
            },
          ],
          cur: vis.length ? d.cur : 0,
        };
      });
      ensureHistoryGuard();
    },
    [ensureHistoryGuard, mobile],
  );

  const launchFromPalette = useCallback(
    (id: LabOpenId, preset?: string) => {
      const next: Win = id === 'projects' ? { kind: 'projects' } : { kind: 'app', id };
      openWin(next, null, preset);
    },
    [openWin],
  );

  const minimizeWin = useCallback(
    (key: number) => {
      setDesk((d) => {
        const { rects } = placeWins(d.ws, { vp, mobile });
        const nextWs = d.ws.map((w) => (w.key === key && !w.closing ? { ...w, minimized: true, frozen: rects.get(w.key) } : w));
        return normalize({ ...d, ws: nextWs }, mobile);
      });
    },
    [vp, mobile],
  );

  const restoreWin = useCallback(
    (key: number, fromEl?: Element | null) => {
      const r = fromEl?.getBoundingClientRect();
      const restoreOrigin: Rect | null = r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
      setDesk((d0) => {
        const z = ++zSeq.current;
        const nextWs = d0.ws.map((w) =>
          w.key === key ? { ...w, minimized: false, frozen: undefined, origin: restoreOrigin ?? w.origin, z } : w,
        );
        return normalize({ ...d0, ws: nextWs }, mobile, key);
      });
    },
    [mobile],
  );

  const closeWin = useCallback(
    (key: number) => {
      const remaining = live.filter((w) => w.key !== key).length;
      if (remaining === 0 && historyGuard.current && !fromPop.current) {
        historyGuard.current = false;
        ignorePop.current = true;
        window.history.back();
      }
      setDesk((d) => normalize({ ...d, ws: shut(d.ws, key, { vp, mobile }) }, mobile));
    },
    [live, vp, mobile],
  );

  const goToZone = useCallback((zone: number) => setDesk((d) => ({ ...normalize(d, mobile), cur: zone })), [mobile]);

  const toFront = useCallback(
    (key: number) =>
      setDesk((d0) => {
        const d = normalize(d0, mobile, key);
        const top = Math.max(0, ...d.ws.map((w) => w.z));
        const me = d.ws.find((w) => w.key === key);
        if (!me) return d0;
        if (me.z === top) return d.cur === d0.cur ? d0 : d;
        const z = ++zSeq.current;
        return { ...d, ws: d.ws.map((w) => (w.key === key ? { ...w, z } : w)) };
      }),
    [mobile],
  );

  const focusSlot = useCallback(
    (slotIndex: number) => {
      const target = visible[slotIndex];
      if (!target) return;
      toFront(target.key);
      const id = target.win.kind === 'app' ? target.win.id : 'projects';
      const el = document.querySelector<HTMLElement>(`.tool-window[data-win="${id}"] .tw-close`);
      el?.focus({ preventScroll: true });
    },
    [visible, toFront],
  );

  useGlobalShortcuts({ onTogglePalette: togglePalette, onFocusSlot: focusSlot });

  const onPopState = useEffectEvent(() => {
    if (ignorePop.current) {
      ignorePop.current = false;
      return;
    }
    if (!live.length) return;
    historyGuard.current = false;
    fromPop.current = true;
    closeWin(live[live.length - 1].key);
    fromPop.current = false;
    if (live.length > 1) ensureHistoryGuard();
  });

  useEffect(() => {
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setBounds = useCallback((key: number, r: Rect) => setWins((ws) => ws.map((w) => (w.key === key ? { ...w, custom: r } : w))), [setWins]);
  const winExited = useCallback((key: number) => setWins((ws) => ws.filter((w) => w.key !== key)), [setWins]);
  const closeFolder = useCallback(
    (mode: 'card' | 'fade' = 'card') => setFolder((f) => (f && !f.closing ? { ...f, closing: mode } : f)),
    [],
  );
  const enterSubfolder = useCallback((sub: SubfolderId) => setFolder((f) => (f && !f.closing ? { ...f, sub } : f)), []);
  const leaveSubfolder = useCallback(() => setFolder((f) => (f && !f.closing ? { ...f, sub: null } : f)), []);
  const folderExited = useCallback(() => setFolder(null), []);
  const folderBlocking = !!folder && !folder.closing;

  const openFolder = (kind: Folder, el: HTMLElement) => {
    returnTo.current = kind;
    if (kind === 'projects') openWin({ kind: 'projects' }, rectOf(el.querySelector('.tools-folder-card') ?? el));
    else {
      lastModalKind.current = kind;
      setFolder({ kind, sub: null, originEl: el, closing: false });
    }
  };

  const pick = (id: Runnable['id'], from: Rect) => {
    picked.current = id;
    setFolder((f) => (f && !f.closing ? { ...f, closing: 'card', below: true } : f));
    openWin({ kind: 'app', id }, from);
  };

  useEffect(() => clearExitOnRestore(), []);
  useEffect(() => installPoke(), []);

  useEscapeLayer(
    'tools-folder',
    ESCAPE_PRIORITY.folder,
    !!folder,
    () => {
      if (!folder) return;
      if (!folder.closing && folder.sub) leaveSubfolder();
      else closeFolder();
    },
  );

  useEscapeLayer(
    'tools-active-window',
    ESCAPE_PRIORITY.window,
    !!front,
    () => {
      if (front) minimizeWin(front.key);
    },
  );

  // semua lapisan tertutup: fokus kembali ke folder yang membukanya (menunggu commit: <main> masih inert)
  const anyOpen = hasAnyLive || !!folder;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !anyOpen && returnTo.current) {
      document.querySelector<HTMLElement>(`.tools-folder[data-folder="${returnTo.current}"]`)?.focus({ preventScroll: true });
    }
    wasOpen.current = anyOpen;
  }, [anyOpen]);

  const winId = win?.kind === 'app' ? win.id : win ? 'projects' : null;
  const wasFolder = useRef(false);
  useEffect(() => {
    if (wasFolder.current && !folder && winId) {
      if (picked.current === null) {
        document.querySelector<HTMLElement>(`.dock-item[data-folder="${lastModalKind.current}"]`)?.focus({ preventScroll: true });
      } else if (picked.current === winId) {
        const target =
          winId === 'calculator'
            ? '.calc-input'
            : winId === 'ideavault'
              ? '.iv-input'
              : winId === 'vertex'
                ? '.vertex-price'
                : '.tw-close';
        const el = document.querySelector<HTMLElement>(`.tool-window[data-win="${winId}"] ${target}`);
        el?.focus({ preventScroll: true });
        if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length);
      }
    }
    if (!folder) picked.current = null;
    wasFolder.current = !!folder;
  }, [folder, winId]);

  const { rects, shift } = placeWins(wins, { vp, mobile });
  const zoneView = compactZones(visible.map((w) => w.zone), desk.cur, mobile);
  const stageX = zoneView.current * shift;

  const desktopRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = desktopRef.current?.querySelector<HTMLElement>('.tools-clock');
    if (!el) return;
    // offsetTop tidak terpengaruh transform: posisi alami jam
    const natural = el.offsetTop + el.offsetHeight / 2;
    const dy = hasAnyLive ? clockShift(vp.h - DOCK_SPACE - vp.insets.bottom, natural, el.offsetHeight) : 0;
    el.style.setProperty('--clock-dy', `${Math.round(dy)}px`);
  }, [hasAnyLive, vp]);

  const dockRef = useRef<HTMLElement>(null);
  const hadWin = useRef(hasAnyLive);
  useLayoutEffect(() => {
    if (hadWin.current === hasAnyLive) return;
    hadWin.current = hasAnyLive;
    if (desktopRef.current && dockRef.current) flyFolders(desktopRef.current, dockRef.current, hasAnyLive, reduced);
  }, [hasAnyLive, reduced]);

  const modalEntries: readonly FolderEntry[] = folder
    ? folder.sub
      ? itemsForSubfolder(folder.sub).map((item): FolderEntry => ({ kind: 'app', item }))
      : entriesForFolder(folder.kind)
    : [];
  const modalTitle = folder
    ? folder.sub
      ? labCopy.subfolders[folder.sub].name
      : labCopy.folders[folder.kind]
    : labCopy.folders.tools;
  const folderW = Math.min(420, vp.w - 32);
  const folderTop = raw.insets.top + islandReserve(mobile);
  const nominalFolderH = 72 + modalEntries.length * 80 + 16;
  const safeMaxFolderH = Math.max(152, vp.h - folderTop - (hasAnyLive ? DOCK_SPACE : 16) - raw.insets.bottom);
  const folderH = Math.min(nominalFolderH, safeMaxFolderH);
  const folderRect: Rect = {
    x: Math.round((vp.w - folderW) / 2),
    y: Math.max(folderTop, Math.round((vp.h - folderH) / 2)),
    w: folderW,
    h: folderH,
  };

  const folderButton = (kind: Folder, cls: string) => {
    const label = labCopy.folders[kind];
    return (
      <button
        key={kind}
        type="button"
        className={cls}
        data-folder={kind}
        onClick={(e) => openFolder(kind, e.currentTarget)}
        aria-haspopup="dialog"
        aria-label={`Folder ${label}`}
      >
        <span className="tools-folder-card" aria-hidden>
          <FolderIcon kind={kind} />
        </span>
        <span className="tools-folder-label">{label}</span>
      </button>
    );
  };

  return (
    <>
      <Wallpaper reduced={reduced} lite={lite} />
      <div id="tools-safe" aria-hidden />
      <Island
        space="projects"
        lang={lang}
        onChangeLang={handleChangeLang}
        reduced={reduced}
        blocked={folderBlocking}
      />

      <main ref={desktopRef} className={hasAnyLive ? 'tools-desktop has-window' : 'tools-desktop'} style={ARRIVE_VARS} inert={anyOpen} aria-hidden={anyOpen || undefined}>
        <Clock lang={lang} />
        <div className="tools-folders" lang={lang}>
          {FOLDERS.map((kind) => folderButton(kind, 'tools-folder'))}
        </div>
      </main>

      <div
        className="tools-stage"
        style={{ transform: `translateX(${-stageX}px)`, transition: reduced ? 'none' : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      >
        {wins.map((w) => (
          <ToolWindowFor
            key={w.key}
            winKey={w.key}
            win={w.win}
            lang={lang}
            presetId={w.presetId}
            resetKey={w.resetKey}
            minimized={w.minimized}
            rect={rects.get(w.key)!}
            origin={w.origin}
            stageX={stageX}
            reduced={reduced}
            inert={folderBlocking}
            inactive={mobile ? w.zone !== zoneView.current : w.key !== front?.key}
            closing={w.closing}
            z={w.z}
            vp={vp}
            movable={!mobile}
            onFront={() => toFront(w.key)}
            onBounds={(r) => setBounds(w.key, r)}
            onMinimize={() => minimizeWin(w.key)}
            onClose={() => closeWin(w.key)}
            onExited={() => winExited(w.key)}
            onRun={(id, from) => openWin({ kind: 'app', id }, from)}
          />
        ))}
      </div>

      {mobile && zoneView.max > 0 && (
        <div className="tools-zone-nav" inert={folderBlocking}>
          {zoneView.current > 0 && (
            <button type="button" className="tools-zone-btn is-left" onClick={() => goToZone(zoneView.current - 1)} aria-label={labCopy.zoneNav.left} title={labCopy.zoneNav.left}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {zoneView.current < zoneView.max && (
            <button type="button" className="tools-zone-btn is-right" onClick={() => goToZone(zoneView.current + 1)} aria-label={labCopy.zoneNav.right} title={labCopy.zoneNav.right}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* selalu terpasang (tersembunyi tanpa jendela) supaya kotak ikonnya bisa diukur untuk terbang folder ↔ dock */}
      <nav ref={dockRef} className={hasAnyLive ? 'tools-dock is-shown' : 'tools-dock'} aria-label={labCopy.dock.ariaLabel} lang={lang} inert={!hasAnyLive || folderBlocking}>
        <span className="dock-bg" aria-hidden />
        {FOLDERS.map((kind) => folderButton(kind, 'dock-item'))}
        {minimizedWins.length > 0 && <span className="dock-sep" aria-hidden />}
        {minimizedWins.map((mw) => {
          const label = mw.win.kind === 'projects' ? labCopy.folders.projects : runnableById(mw.win.id).name;
          return (
            <button
              key={mw.key}
              type="button"
              className="dock-min-btn"
              data-dock-win={mw.key}
              onClick={(e) => restoreWin(mw.key, e.currentTarget)}
              aria-label={labCopy.dock.restore(label)}
              title={labCopy.dock.restore(label)}
            >
              {mw.win.kind === 'app' ? <ProjectTile id={mw.win.id} size={22} /> : <FolderIcon kind="projects" />}
              <span className="dock-min-label">{label}</span>
            </button>
          );
        })}
      </nav>

      {folder && (
        <FolderModal
          title={modalTitle}
          lang={lang}
          entries={modalEntries}
          originEl={folder.originEl}
          rect={folderRect}
          reduced={reduced}
          closing={folder.closing}
          belowWindows={!!folder.below}
          canBack={!!folder.sub}
          activeSubfolder={folder.sub}
          onBack={leaveSubfolder}
          onEnterSubfolder={enterSubfolder}
          onPick={pick}
          onRequestClose={() => closeFolder('card')}
          onExited={folderExited}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        mode="lab"
        lang={lang}
        reduced={reduced}
        onClose={closePalette}
        onLaunchLabTool={launchFromPalette}
      />
    </>
  );
}

function ToolWindowFor({
  winKey,
  win,
  lang,
  presetId,
  resetKey,
  minimized,
  rect,
  origin,
  stageX,
  reduced,
  inert,
  inactive,
  closing,
  z,
  vp,
  movable,
  onFront,
  onBounds,
  onMinimize,
  onClose,
  onExited,
  onRun,
}: {
  winKey: number;
  z: number;
  vp: { w: number; h: number };
  movable: boolean;
  onFront: () => void;
  onBounds: (r: Rect) => void;
  onMinimize: () => void;
  win: Win;
  lang: HomeLang;
  presetId?: string;
  resetKey: number;
  minimized: boolean;
  rect: Rect;
  origin: Rect | null;
  stageX: number;
  reduced: boolean;
  inert: boolean;
  inactive: boolean;
  closing: boolean;
  onClose: () => void;
  onExited: () => void;
  onRun: (id: Runnable['id'], from: Rect) => void;
}) {
  const labCopy = getLabCopy(lang);
  const toolId = win.kind === 'app' ? win.id : 'projects';
  const runtime = useWorkerStatus(toolId);
  const common = {
    winKey,
    lang,
    rect,
    origin,
    stageX,
    reduced,
    inert,
    closing,
    minimized,
    z,
    vp,
    movable,
    onFront,
    onBounds,
    onMinimize,
    onClose,
    onExited,
  };

  if (win.kind === 'projects') {
    return (
      <ToolWindow id="projects" title={labCopy.projects.windowTitle} icon={<FolderIcon kind="projects" />} {...common} focusClose={false}>
        <ProjectsContent lang={lang} reduced={reduced} onRun={onRun} />
      </ToolWindow>
    );
  }

  const tool = runnableById(win.id);
  const instanceKey = `${tool.id}-${presetId ?? 'default'}-${resetKey}`;

  return (
    <ToolWindow
      id={tool.id}
      title={tool.name}
      icon={<ProjectTile id={tool.id} size={56} />}
      titleIcon={<ProjectTile id={tool.id} size={18} />}
      workerStatus={runtime.status}
      onRetryWorker={runtime.retry}
      {...common}
      focusClose={tool.id === 'localkey' || tool.id === 'chop' || tool.id === 'sift'}
    >
      <Suspense fallback={<div className="tw-loading">{labCopy.window.loading(tool.name)}</div>}>
        {tool.id === 'calculator' ? (
          <LazyCalculatorTool key={instanceKey} lang={lang} presetId={presetId} />
        ) : tool.id === 'ideavault' ? (
          <LazyIdeaVaultTool key={instanceKey} lang={lang} inactive={inactive || inert || closing || minimized} />
        ) : tool.id === 'chop' ? (
          <LazyChopTool key={instanceKey} lang={lang} />
        ) : tool.id === 'sift' ? (
          <LazySiftTool key={instanceKey} lang={lang} />
        ) : tool.id === 'vertex' ? (
          <LazyVertexTool key={instanceKey} lang={lang} presetId={presetId} />
        ) : (
          <LazyLocalKeyTool key={instanceKey} lang={lang} presetId={presetId} />
        )}
      </Suspense>
    </ToolWindow>
  );
}
