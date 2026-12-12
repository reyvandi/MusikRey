import {
  CaretDownIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  MagnifyingGlassIcon,
  MicrophoneStageIcon,
  MoonStarsIcon,
  QueueIcon,
  RadioIcon,
  VideoCameraSlashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n";
import { cn, formatTime } from "../lib/format";
import type { Track } from "../lib/types";
import { selectCurrent, usePlayer, useStatusText } from "../player/player";
import { useUi, type PanelTab } from "../stores/ui";
import { useAppearance } from "../stores/appearance";
import { usePlaybackDebug } from "../lib/debug";
import { ArtistLink } from "./ArtistLink";
import { Artwork, Vinyl } from "./Artwork";
import { FavoriteButton, ModeSwitch, Transport } from "./Controls";
import { IconButton } from "./IconButton";
import { download, downloadsAvailable, useDownloads } from "../lib/downloads";
import { LyricsView, useLyricsNavigation } from "./Lyrics";
import { QueueList } from "./Queue";
import { SLOT, VideoSlot } from "./Video";

/** Artwork or the live video, with a soft ambient glow from the cover behind it. */
function Stage({ track, slot, className }: { track: Track; slot: number; className?: string }) {
  const t = useT();
  const showsVideo = usePlayer((s) => s.mediaKind === "video");
  const aspect = usePlayer((s) => s.videoAspect);
  // In Video mode on a song: say we're looking for its clip, or that it has none.
  const note = usePlayer((s) =>
    s.preferVideo ? (s.videoNote ?? (s.statusText === "findingClip" ? s.statusText : null)) : null,
  );
  if (showsVideo) {
    const portrait = aspect < 1;
    return (
      <div className="flex justify-center">
        <VideoSlot
          priority={slot}
          expandable
          className={cn("rounded-[22px]", portrait ? "h-[min(52dvh,560px)]" : "w-full")}
          style={{ aspectRatio: Math.min(16 / 9, Math.max(9 / 16, aspect)) }}
        />
      </div>
    );
  }
  return (
    <div className={cn("relative mx-auto aspect-square w-full", className)}>
      <img
        src={track.thumb}
        alt=""
        aria-hidden="true"
        className="absolute inset-[8%] h-[84%] w-[84%] scale-110 rounded-full object-cover opacity-50 blur-3xl"
      />
      <div className="relative size-full overflow-hidden rounded-[30px] shadow-[0_30px_70px_-20px_rgb(0_0_0/0.8)]">
        <Artwork
          src={track.art}
          fallback={track.thumb}
          alt={t.nowPlaying.coverOf(track.title)}
          iconSize={48}
          className="size-full"
        />
      </div>
      {note && (
        <span className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-full bg-black/65 px-3 py-2 text-center text-[13px] font-medium text-white backdrop-blur-md">
          {note === "findingClip" ? (
            <MagnifyingGlassIcon size={16} className="shrink-0" />
          ) : (
            <VideoCameraSlashIcon size={16} className="shrink-0" />
          )}{" "}
          {note === "findingClip" ? t.player.status.findingClip : t.player.noClip}
        </span>
      )}
    </div>
  );
}

function TrackHeading({ track, large = false }: { track: Track; large?: boolean }) {
  const statusText = useStatusText();
  const status = usePlayer((s) => s.status);
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <h2 className={cn("truncate font-semibold tracking-tight", large ? "text-[26px] leading-tight" : "text-lg")}>{track.title}</h2>
        <p className={cn("truncate", large ? "text-base" : "text-sm", status === "error" ? "text-danger" : "text-fg-2")}>
          {statusText ?? (
            <>
              {/* `large` is the phone sheet: the artist page replaces it in history, so Back doesn't reopen it. */}
              <ArtistLink track={track} replace={large} />
              {track.album && ` · ${track.album}`}
            </>
          )}
        </p>
      </div>
      <FavoriteButton track={track} size={large ? "lg" : "md"} />
    </div>
  );
}

function usePanelTab(): { tab: PanelTab; showLyrics: boolean } {
  const tab = useUi((s) => s.panelTab);
  const { atLyrics } = useLyricsNavigation();
  if (!atLyrics) return { tab, showLyrics: true };
  // The lyrics already fill the middle column: repeating them here would just be a smaller copy.
  return { tab: tab === "lyrics" ? "playing" : tab, showLyrics: false };
}

function PanelBody({ tab, slot }: { tab: PanelTab; slot: number }) {
  const track = usePlayer(selectCurrent);
  const startRadio = usePlayer((s) => s.startRadio);
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const t = useT();

  if (tab === "queue") return <QueueList />;
  if (tab === "lyrics") return <LyricsView className="h-full" />;
  if (!track) {
    return <p className="px-2 py-16 text-center text-sm text-fg-2">{t.nowPlaying.playSomething}</p>;
  }
  const nextUp = queue[index + 1];
  return (
    <div className="flex flex-col gap-5 px-1 pb-4">
      <Stage track={track} slot={slot} />
      <TrackHeading track={track} />
      <ModeSwitch />
      <button
        type="button"
        onClick={() => void startRadio(track)}
        className="flex h-11 items-center justify-center gap-2 rounded-full bg-surface-1 text-sm font-medium ring-1 ring-line transition-colors hover:bg-surface-3 active:scale-[0.98]"
      >
        <RadioIcon size={18} /> {t.nowPlaying.startRadio}
      </button>
      {nextUp && (
        <div className="rounded-[20px] bg-surface-1 p-3 ring-1 ring-line">
          <p className="pb-2 text-xs font-medium text-fg-3">{t.nowPlaying.upNext}</p>
          <div className="flex items-center gap-3">
            <Artwork src={nextUp.thumb} className="size-10 rounded-[12px]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{nextUp.title}</p>
              <p className="truncate text-xs text-fg-2">{nextUp.artist}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PanelTabs({ tab, showLyrics, onTab }: { tab: PanelTab; showLyrics: boolean; onTab: (t: PanelTab) => void }) {
  const t = useT();
  const tabs = [
    ["playing", t.nowPlaying.tabPlaying],
    ["lyrics", t.nowPlaying.tabLyrics],
    ["queue", t.nowPlaying.tabQueue],
  ] as const;
  return (
    <div role="tablist" className="flex gap-1">
      {tabs
        .filter(([id]) => showLyrics || id !== "lyrics")
        .map(([id, label]) => (
        <button
          key={id}
          role="tab"
          type="button"
          aria-selected={tab === id}
          onClick={() => onTab(id)}
          className={cn(
            "h-9 rounded-full px-4 text-sm font-medium transition-colors",
            tab === id ? "bg-surface-4 text-fg" : "text-fg-2 hover:text-fg",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Docked right column (≥1280px). */
export function SidePanel() {
  const { tab, showLyrics } = usePanelTab();
  const openPanel = useUi((s) => s.openPanel);
  const togglePanel = useUi((s) => s.togglePanel);
  const t = useT();
  return (
    <aside className="island hidden w-[360px] shrink-0 xl:flex" aria-label={t.nowPlaying.panel}>
      <div className="island-core flex w-full flex-col overflow-hidden">
        <div className="flex h-16 items-center justify-between px-3">
          <PanelTabs tab={tab} showLyrics={showLyrics} onTab={openPanel} />
          <IconButton label={t.nowPlaying.closePanel} size="sm" onClick={() => togglePanel(tab)}>
            <XIcon size={18} />
          </IconButton>
        </div>
        <div className="scroll-area flex-1 overflow-y-auto px-2">
          <PanelBody tab={tab} slot={SLOT.panel} />
        </div>
      </div>
    </aside>
  );
}

/** Same content as an overlay drawer for tablets and small laptops (768-1279px). */
export function PanelDrawer() {
  const open = useUi((s) => s.drawerOpen);
  const { tab, showLyrics } = usePanelTab();
  const openPanel = useUi((s) => s.openPanel);
  const close = useUi((s) => s.closePanel);
  const reduce = useReducedMotion();
  const t = useT();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 hidden md:block xl:hidden">
          <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
          <motion.aside
            aria-label={t.nowPlaying.panel}
            data-escape-closes
            initial={reduce ? { opacity: 0 } : { x: "105%" }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { x: "105%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            className="island drawer-top absolute right-2 bottom-2 flex w-[380px] max-w-[calc(100vw-16px)]"
          >
            <div className="island-core flex w-full flex-col overflow-hidden">
              <div className="flex h-16 items-center justify-between px-3">
                <PanelTabs tab={tab} showLyrics={showLyrics} onTab={openPanel} />
                <IconButton label={t.common.close} size="sm" onClick={close}>
                  <XIcon size={18} />
                </IconButton>
              </div>
              <div className="scroll-area flex-1 overflow-y-auto px-2">
                <PanelBody tab={tab} slot={SLOT.panel} />
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const RING_R = 48;
const RING_C = 2 * Math.PI * RING_R;

/**
 * The phone player's centrepiece: the cover as a turning record inside a progress ring. Drag along the ring to
 * seek; anywhere else on it starts the drag that closes the sheet.
 */
function DiscStage({ track, onDragStart }: { track: Track; onDragStart: (e: ReactPointerEvent) => void }) {
  const t = useT();
  const reduce = useReducedMotion();
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const index = usePlayer((s) => s.index);
  const playing = usePlayer((s) => s.status === "playing");
  const box = useRef<HTMLDivElement>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  // Which way the record slides when the track changes: forward from the right, back from the left.
  const last = useRef(index);
  const dir = index >= last.current ? 1 : -1;
  useEffect(() => {
    last.current = index;
  }, [index]);

  const frac = duration > 0 ? Math.min(1, Math.max(0, (scrub ?? position) / duration)) : 0;
  const angle = frac * 2 * Math.PI;

  const fracAt = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
    return (a < 0 ? a + 2 * Math.PI : a) / (2 * Math.PI);
  };
  const onRing = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / r.width;
    return d > 0.4 && d < 0.56;
  };

  return (
    <div
      ref={box}
      className="relative mx-auto aspect-square w-full max-w-[min(100%,48dvh)] touch-none"
      onPointerDown={(e) => {
        if (duration > 0 && onRing(e)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setScrub(fracAt(e) * duration);
        } else onDragStart(e);
      }}
      onPointerMove={(e) => scrub !== null && setScrub(fracAt(e) * duration)}
      onPointerUp={() => {
        if (scrub !== null) seek(scrub);
        setScrub(null);
      }}
      onPointerCancel={() => setScrub(null)}
      role="slider"
      aria-label={t.player.progress}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(scrub ?? position)}
      aria-valuetext={formatTime(scrub ?? position)}
    >
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 -rotate-90 overflow-visible">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--accent)" }} />
            <stop offset="100%" style={{ stopColor: "var(--accent-2)" }} />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={RING_R} fill="none" stroke="var(--line)" strokeWidth="0.6" />
        <circle
          cx="50"
          cy="50"
          r={RING_R}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth={scrub !== null ? 1.8 : 1.3}
          strokeLinecap="round"
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - frac)}
          style={{ transition: scrub !== null ? "stroke-width .2s" : "stroke-dashoffset .5s linear, stroke-width .3s" }}
        />
      </svg>
      {/* The glowing head of the progress. */}
      <span
        className={cn(
          "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_14px_3px_var(--accent)] transition-[width,height] duration-300",
          scrub !== null ? "size-4" : "size-3",
          duration > 0 ? "opacity-100" : "opacity-0",
        )}
        style={{ left: `${50 + RING_R * Math.sin(angle)}%`, top: `${50 - RING_R * Math.cos(angle)}%` }}
      />

      <motion.div
        layoutId={reduce ? undefined : "np-cover"}
        animate={reduce ? undefined : { scale: playing ? 1 : 0.92 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="absolute inset-[9%] rounded-full shadow-[0_0_0_10px_rgb(255_255_255/0.035),0_0_0_22px_rgb(255_255_255/0.02),0_30px_70px_-20px_rgb(0_0_0/0.85)]"
      >
        <AnimatePresence initial={false} custom={dir}>
          <motion.div
            key={track.id}
            custom={dir}
            className="absolute inset-0"
            initial={reduce ? false : { opacity: 0, x: dir * 70 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: -dir * 70 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              className="size-full"
              initial={reduce ? false : { rotate: -200 }}
              animate={{ rotate: 0 }}
              transition={{ type: "spring", stiffness: 60, damping: 14, mass: 0.9 }}
            >
              <Vinyl
                src={track.art}
                fallback={track.thumb}
                alt={t.nowPlaying.coverOf(track.title)}
                iconSize={48}
                spinning={playing}
                speed="slow"
                grooves
                className="size-full"
              />
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* The tonearm: swings onto the record when the music plays, lifts off when it pauses. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute top-[3%] right-[3%] h-[54%] w-[6%] origin-top"
        initial={reduce ? false : { rotate: 4 }}
        animate={{ rotate: playing ? 27 : 4 }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 70, damping: 13, mass: 1.1 }}
      >
        {/* pivot */}
        <span className="glass absolute top-0 left-1/2 aspect-square w-[190%] -translate-x-1/2 -translate-y-1/3 rounded-full">
          <span className="absolute inset-[30%] rounded-full bg-gradient-to-br from-white/70 to-white/20" />
        </span>
        {/* arm */}
        <span className="absolute top-[6%] left-1/2 h-[82%] w-[3px] -translate-x-1/2 rounded-full bg-gradient-to-b from-white/80 via-white/55 to-white/35 shadow-[0_0_8px_rgb(0_0_0/0.5)]" />
        {/* headshell */}
        <span className="absolute bottom-0 left-1/2 h-[14%] w-[130%] -translate-x-[35%] rotate-[18deg] rounded-[5px] bg-gradient-to-b from-white/85 to-white/45 shadow-[0_4px_10px_rgb(0_0_0/0.45)]" />
      </motion.div>
    </div>
  );
}

/** Settings → Layout → Debug info: what happened when this track was resolved and played. */
function PlaybackDebugBox({ trackId }: { trackId: string }) {
  const show = useAppearance((s) => s.debug);
  const info = usePlaybackDebug((s) => s.playback);
  const lyr = usePlaybackDebug((s) => s.lyrics);
  if (!show) return null;
  const d = info?.id === trackId ? info : null;
  const lines = d
    ? [
        `MusicRey debug · play ${d.id}`,
        d.source && `source: ${d.source}`,
        d.client && `client: ${d.client}`,
        d.tried && `tried: ${d.tried}`,
        d.mime && `format: ${d.mime.split(";")[0]}`,
        d.nativeError && `native error: ${d.nativeError}`,
        d.fallbackError && `in-app error: ${d.fallbackError}`,
        d.streamError && `stream: ${d.streamError}${d.failedAfterSec !== undefined ? ` after ${d.failedAfterSec}s` : ""}`,
        lyr && lyr.id === trackId && `lyrics: ${lyr.outcome}${lyr.errors.length ? ` (${lyr.errors[0]})` : ""}`,
      ]
    : [`MusicRey debug · play ${trackId}`, "no info yet (resolved before Debug info was on, or from cache)"];
  return (
    <pre
      className="card max-h-28 overflow-y-auto rounded-[18px] px-3 py-2 text-[10.5px] leading-snug whitespace-pre-wrap text-fg-2"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {lines.filter(Boolean).join("\n")}
    </pre>
  );
}

function SheetPill({
  label,
  icon,
  active,
  compact,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  active?: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "press card flex h-10 items-center rounded-full font-medium",
        compact ? "gap-1.5 px-3 text-[12px]" : "gap-2 px-4 text-[13px]",
        active ? "text-accent-text" : "text-fg-2",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/**
 * MusicRey: download the playing song from the player itself. Once it's on the phone the pill only says so: no second
 * download (removing one stays in the ⋯ menu and Settings).
 */
function SheetDownloadPill({ track }: { track: Track }) {
  const t = useT();
  const state = useDownloads((s): "done" | "queued" | "error" | number | null => {
    if (s.items[track.id]) return "done";
    const p = s.progress[track.id];
    return p === undefined ? null : p;
  });
  const done = state === "done";
  const busy = state === "queued" || typeof state === "number";
  const label = done
    ? t.downloads.downloaded
    : typeof state === "number"
      ? `${Math.round(state * 100)}%`
      : state === "queued"
        ? t.downloads.waiting
        : state === "error"
          ? t.downloads.retry
          : t.downloads.download;
  return (
    <button
      type="button"
      disabled={done || busy}
      aria-label={done ? t.downloads.downloaded : t.downloads.download}
      onClick={() => download([track])}
      className={cn(
        "card flex h-10 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap tabular-nums",
        done ? "text-accent-text" : busy ? "text-fg-2" : "press text-fg-2",
        state === "error" && "text-danger",
      )}
    >
      {done ? (
        <CheckCircleIcon size={16} weight="fill" />
      ) : busy ? (
        <CircleNotchIcon size={16} className="animate-spin" />
      ) : (
        <DownloadSimpleIcon size={16} />
      )}
      {label}
    </button>
  );
}

/** Full-screen Now Playing for phones. Drag down (or Back) to close. */
export function NowPlayingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const track = usePlayer(selectCurrent);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const sleeping = usePlayer((s) => !!s.sleepTimer);
  const statusText = useStatusText();
  const status = usePlayer((s) => s.status);
  const setSleepOpen = useUi((s) => s.setSleepOpen);
  const openMenu = useUi((s) => s.openMenu);
  const { atLyrics, toggle: toggleLyrics } = useLyricsNavigation();
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const [view, setView] = useState<"player" | "queue">("player");
  const t = useT();
  // The record flies in from the mini player (shared layout), so the sheet itself only fades and lifts a little.
  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: 40 };
  const rise = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: 0.1 + i * 0.05, type: "spring" as const, stiffness: 320, damping: 30 },
        };

  return createPortal(
    <AnimatePresence onExitComplete={() => setView("player")}>
      {open && track && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={t.nowPlaying.title}
          initial={enter}
          animate={{ opacity: 1, y: 0 }}
          exit={enter}
          transition={{ type: "spring", stiffness: 340, damping: 34 }}
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.9 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 700) onClose();
          }}
          className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-bg md:hidden"
        >
          {/* Violet light from the top, pink from below, and the cover's own colours drifting in between. */}
          <AnimatePresence initial={false}>
            <motion.div
              key={track.id}
              className="cover-aurora opacity-45"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.45 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
            >
              <img src={track.thumb} alt="" aria-hidden="true" />
              <img src={track.thumb} alt="" aria-hidden="true" />
            </motion.div>
          </AnimatePresence>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_45%_at_50%_0%,rgb(192_132_252/0.45),transparent_70%),radial-gradient(60%_40%_at_100%_100%,rgb(244_114_182/0.28),transparent_70%)]" />
          <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-bg/40 to-bg/80" />

          <div className="overlay-top relative flex flex-1 flex-col px-6">
            <div className="flex h-16 touch-none items-center justify-between gap-3" onPointerDown={(e) => drag.start(e)}>
              <IconButton label={t.common.close} onClick={onClose} className="card -ml-1 text-fg">
                <CaretDownIcon size={20} />
              </IconButton>
              <div className="min-w-0 text-center">
                <p className="text-[10px] font-semibold tracking-[0.22em] text-fg-2 uppercase">{t.nowPlaying.title}</p>
                <p className="truncate text-[14px] font-semibold">{track.album || track.artist}</p>
              </div>
              <IconButton
                label={t.trackList.moreFor(track.title)}
                className="card -mr-1 text-fg"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  openMenu({ track, x: r.right - 256, y: r.bottom + 6 });
                }}
              >
                <DotsThreeIcon size={22} weight="bold" />
              </IconButton>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {view === "queue" ? (
                <motion.div
                  key="queue"
                  initial={reduce ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: 24 }}
                  transition={{ type: "spring", stiffness: 340, damping: 32 }}
                  className="scroll-area -mx-3 flex-1 overflow-y-auto pb-24"
                >
                  <QueueList />
                </motion.div>
              ) : (
                <motion.div
                  key="player"
                  initial={reduce ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduce ? undefined : { opacity: 0 }}
                  className="flex flex-1 flex-col justify-evenly gap-3"
                >
                  <div className="px-2 pt-2">
                    <DiscStage track={track} onDragStart={(e) => drag.start(e)} />
                  </div>
                  <div className="flex flex-col gap-5">
                    <motion.div {...rise(0)} className="grid grid-cols-[40px_1fr_40px] items-center gap-2">
                      <span />
                      <div className="min-w-0 text-center">
                        <h2 className="truncate text-[28px] leading-tight font-bold">{track.title}</h2>
                        <p className={cn("truncate text-[15px]", status === "error" ? "text-danger" : "text-fg-2")}>
                          {statusText ?? (
                            <>
                              <ArtistLink track={track} replace />
                              {track.album && ` · ${track.album}`}
                            </>
                          )}
                        </p>
                      </div>
                      <FavoriteButton track={track} size="lg" tone="fav" />
                    </motion.div>
                    <motion.div {...rise(1)}>
                      <ModeSwitch className="justify-center" />
                    </motion.div>
                    <motion.div {...rise(1)} className="-mb-2 flex justify-between text-[13px] text-fg-2 tabular-nums">
                      <span>{formatTime(position)}</span>
                      <span>-{formatTime(Math.max(0, duration - position))}</span>
                    </motion.div>
                    <motion.div {...rise(2)}>
                      <Transport big />
                    </motion.div>
                    <PlaybackDebugBox trackId={track.id} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.div
              {...rise(3)}
              className={cn(
                "flex justify-center pt-3 pb-[calc(18px+env(safe-area-inset-bottom))]",
                // Four pills on a phone: a little tighter so they stay on one line.
                downloadsAvailable && track ? "gap-1.5 px-2" : "gap-2",
              )}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <SheetPill compact={downloadsAvailable} label={t.nowPlaying.timer} icon={<MoonStarsIcon size={16} />} active={sleeping} onClick={() => setSleepOpen(true)} />
              <SheetPill compact={downloadsAvailable} label={t.nowPlaying.tabLyrics} icon={<MicrophoneStageIcon size={16} />} active={atLyrics} onClick={toggleLyrics} />
              <SheetPill
                compact={downloadsAvailable}
                label={t.nowPlaying.tabQueue}
                icon={<QueueIcon size={16} />}
                active={view === "queue"}
                onClick={() => setView(view === "queue" ? "player" : "queue")}
              />
              {downloadsAvailable && track && <SheetDownloadPill track={track} />}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
