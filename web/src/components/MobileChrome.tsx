import { HouseIcon, MagnifyingGlassIcon, MusicNotesSimpleIcon } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { NavLink, useNavigate } from "react-router";
import { cn } from "../lib/format";
import { useT } from "../i18n";
import { NOW_PLAYING_HASH, paths } from "../lib/routes";
import { selectCurrent, usePlayer, useStatusText } from "../player/player";
import { Vinyl } from "./Artwork";
import { PlayPauseIcon } from "./Controls";

const tabs = [
  { to: paths.home, key: "home", Icon: HouseIcon, end: true },
  { to: paths.search, key: "search", Icon: MagnifyingGlassIcon, end: false },
  { to: paths.library, key: "library", Icon: MusicNotesSimpleIcon, end: false },
] as const;

/** Spring shared by the floating chrome: quick to settle, with a hint of bounce. */
export const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 } as const;
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Floating capsule, centred. Only the active tab shows its name: the gradient pill glides to it and the
 * label opens up beside the icon.
 */
export function TabBar() {
  const t = useT();
  const reduce = useReducedMotion();
  return (
    <nav aria-label={t.nav.main} className="fixed inset-x-0 bottom-[calc(12px+env(safe-area-inset-bottom))] z-20 flex justify-center">
      <ul className="glass flex h-[62px] items-center gap-1 rounded-full p-1.5">
        {tabs.map(({ to, key, Icon, end }) => (
          <li key={to} className="h-full">
            <NavLink
              to={to}
              end={end}
              aria-label={t.nav[key]}
              className={({ isActive }) =>
                cn(
                  "press relative flex h-full items-center justify-center rounded-full px-[15px]",
                  isActive ? "text-accent-ink" : "text-fg-2",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId={reduce ? undefined : "tab-pill"}
                      transition={SPRING}
                      className="grad absolute inset-0 rounded-full shadow-[0_8px_22px_-8px_var(--accent)]"
                    />
                  )}
                  <motion.span
                    className="relative shrink-0"
                    initial={false}
                    animate={isActive && !reduce ? { y: [0, -5, 0], scale: [1, 1.18, 1], rotate: [0, -8, 0] } : { y: 0, scale: 1, rotate: 0 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Icon size={22} weight={isActive ? "fill" : "regular"} />
                  </motion.span>
                  <motion.span
                    initial={false}
                    animate={{ maxWidth: isActive ? 90 : 0, opacity: isActive ? 1 : 0, marginLeft: isActive ? 8 : 0 }}
                    transition={{ duration: reduce ? 0 : 0.45, ease: EASE }}
                    className="relative overflow-hidden text-[14px] font-semibold whitespace-nowrap"
                  >
                    {t.nav[key]}
                  </motion.span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Floating capsule above the tab bar. The record turns while music plays, and flies into the full player
 * when it opens (shared `np-cover`), so it's hidden while the full player is up.
 */
export function MiniPlayer({ hidden = false }: { hidden?: boolean }) {
  const track = usePlayer(selectCurrent);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const status = usePlayer((s) => s.status);
  const statusText = useStatusText();
  const toggle = usePlayer((s) => s.toggle);
  const reduce = useReducedMotion();
  const t = useT();
  const navigate = useNavigate();
  if (!track || hidden) return null;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const playing = status === "playing";

  return (
    <motion.div
      initial={reduce ? false : { y: 24, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={SPRING}
      className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md"
    >
      <div className="glass relative overflow-hidden rounded-full">
        <div className="relative flex h-[62px] items-center gap-3 pr-1.5 pl-1.5">
          <button
            type="button"
            onClick={() => navigate({ hash: NOW_PLAYING_HASH })}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            aria-label={t.player.openNowPlaying(track.title)}
          >
            <motion.div layoutId={reduce ? undefined : "np-cover"} transition={SPRING} className="size-[50px] shrink-0 rounded-full">
              <Vinyl src={track.thumb} spinning={playing} className="size-full" />
            </motion.div>
            <motion.span key={track.id} initial={reduce ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="min-w-0">
              <span className="block truncate text-[15px] font-semibold tracking-tight">{track.title}</span>
              <span className={cn("block truncate text-[13px]", status === "error" ? "text-danger" : "text-fg-2")}>
                {statusText ?? track.artist}
              </span>
            </motion.span>
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={status === "loading" ? t.common.stopLoading : playing ? t.common.pause : t.common.play}
            className="group/play press grad grid size-[50px] shrink-0 place-items-center rounded-full shadow-[0_8px_20px_-8px_var(--accent)]"
          >
            <PlayPauseIcon size={21} />
          </button>
        </div>
        <span className="absolute inset-x-10 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/8">
          <span className="grad block h-full rounded-full transition-[width] duration-500 ease-linear" style={{ width: `${pct}%` }} />
        </span>
      </div>
    </motion.div>
  );
}
