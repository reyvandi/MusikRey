import { ArrowRightIcon, CaretRightIcon, ClockCounterClockwiseIcon, HeartIcon, MagnifyingGlassIcon, PauseIcon, PlayIcon, ShuffleIcon, SparkleIcon } from "@phosphor-icons/react";
import { useMemo, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Vinyl } from "../components/Artwork";
import { LogoMark } from "../components/Brand";
import { PageHeader } from "../components/Page";
import { TrackList, TrackListSkeleton } from "../components/TrackList";
import { useRemote } from "../hooks/useRemote";
import { useT } from "../i18n";
import { api } from "../lib/api";
import { paths } from "../lib/routes";
import { markFlight } from "../lib/flight";
import type { Recap, Track } from "../lib/types";
import { cn, formatTime, shuffled } from "../lib/format";
import { selectCurrent, usePlayer } from "../player/player";
import { useAppearance } from "../stores/appearance";
import { useLibrary } from "../stores/library";

/**
 * In December and January, the year in review (the one ending, or just ended) at the top of Home, once something
 * was counted that year.
 */
function RecapBanner() {
  const t = useT();
  const now = new Date();
  const month = now.getMonth();
  const year = month === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const season = month === 11 || month === 0;
  const recap = useRemote<Recap | null>(`recap:${year}`, (signal) => (season ? api.recap(year, signal) : Promise.resolve(null)));
  if (!season || recap.status !== "ok" || !recap.data) return null;
  return (
    <Link
      to={year === now.getFullYear() ? paths.recap : `${paths.recap}?year=${year}`}
      className="press card group relative mx-4 mb-6 flex items-center gap-4 overflow-hidden rounded-[30px] p-5 md:mx-6 md:p-6"
    >
      <SparkleIcon aria-hidden="true" size={120} weight="fill" className="absolute -right-4 -bottom-8 text-accent opacity-15" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold tracking-tight md:text-xl">{t.recap.banner(year)}</span>
        <span className="mt-0.5 block text-sm text-fg-2">{t.recap.bannerBody}</span>
      </span>
      <span className="grad grid size-11 shrink-0 place-items-center rounded-full transition-transform group-hover:translate-x-0.5">
        <ArrowRightIcon size={20} weight="bold" />
      </span>
    </Link>
  );
}

const RING_R = 46;
const RING_C = 2 * Math.PI * RING_R;

/** The track to pick back up: the one loaded in the player, else the last one played. */
function ContinueCard({ track, current, onPlay }: { track: Track; current: boolean; onPlay: () => void }) {
  const t = useT();
  const position = usePlayer((s) => (current ? s.position : 0));
  const duration = usePlayer((s) => (current ? s.duration : 0));
  const playing = usePlayer((s) => current && s.status === "playing");
  const toggle = usePlayer((s) => s.toggle);
  const frac = duration > 0 ? Math.min(1, position / duration) : 0;
  return (
    <div className="card relative mx-4 flex items-center gap-4 overflow-hidden rounded-[36px] p-3.5 md:mx-6">
      <img src={track.thumb} alt="" aria-hidden="true" className="pointer-events-none absolute -left-10 size-48 rounded-full object-cover opacity-25 blur-3xl" />
      <span className="relative size-[96px] shrink-0">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r={RING_R} fill="none" stroke="var(--line)" strokeWidth="2" />
          <circle cx="50" cy="50" r={RING_R} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - (frac || 0.001))} className="transition-[stroke-dashoffset] duration-500 ease-linear" />
        </svg>
        <Vinyl src={track.art} fallback={track.thumb} spinning={playing} grooves className="absolute inset-[8px]" />
      </span>
      <button type="button" onClick={current ? toggle : onPlay} className="absolute inset-0" aria-label={t.common.playX(track.title)} />
      <span className="pointer-events-none relative min-w-0 flex-1">
        <span className="block text-[11px] font-bold tracking-[0.18em] text-accent-text uppercase">{t.home.continueListening}</span>
        <span className="mt-1 block truncate text-[20px] leading-tight font-bold tracking-tight">{track.title}</span>
        <span className="block truncate text-[14px] text-fg-2">{track.artist}</span>
        {current && duration > 0 && (
          <span className="mt-1 block text-[12px] text-fg-3 tabular-nums">
            {formatTime(position)} / {formatTime(duration)}
          </span>
        )}
      </span>
      <span className={cn("grad pointer-events-none relative mr-1 grid size-14 shrink-0 place-items-center rounded-full shadow-[0_14px_40px_-10px_var(--accent)]", playing && "playing")}>
        {playing ? <PauseIcon size={22} weight="fill" /> : <PlayIcon size={22} weight="fill" />}
      </span>
    </div>
  );
}

/** A small bento tile: an icon in a soft circle and a name. */
function Tile({ to, label, icon, tone }: { to: string; label: string; icon: ReactNode; tone?: "fav" }) {
  return (
    <Link to={to} className="press card flex min-h-[86px] items-center gap-3 rounded-[30px] px-4 py-3">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-full",
          tone === "fav" ? "bg-[var(--fav)]/15 text-[var(--fav)]" : "bg-[var(--card-2)] text-fg-2",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 text-[15px] leading-snug font-semibold">{label}</span>
    </Link>
  );
}

function RecentDisc({ track, onPlay }: { track: Track; onPlay: () => void }) {
  const current = usePlayer((s) => selectCurrent(s)?.id === track.id);
  const playing = usePlayer((s) => s.status === "playing");
  return (
    <button type="button" onClick={onPlay} className="press group flex w-[150px] shrink-0 snap-start flex-col items-center gap-2.5 text-center md:w-44">
      <Vinyl
        src={track.art}
        fallback={track.thumb}
        spinning={current && playing}
        grooves
        className={cn("aspect-square w-full shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)]", current && "ring-2 ring-accent/60")}
      />
      <span className="w-full min-w-0">
        <span className="block truncate text-[14px] font-semibold">{track.title}</span>
        <span className="block truncate text-[12px] text-fg-2">{track.artist}</span>
      </span>
    </button>
  );
}

function SectionHead({ icon, title, to }: { icon: ReactNode; title: string; to?: string }) {
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-3 px-4 md:px-6">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-full bg-[var(--card-2)] text-accent-text">{icon}</span>
        <h2 className="text-[20px] font-bold">{title}</h2>
      </div>
      {to && (
        <Link to={to} className="flex items-center gap-0.5 text-[13px] font-medium text-fg-2 hover:text-fg">
          {t.home.seeAll} <CaretRightIcon size={12} weight="bold" />
        </Link>
      )}
    </div>
  );
}

export default function Home() {
  const { favorites, playlists, history, status } = useLibrary();
  const playList = usePlayer((s) => s.playList);
  const current = usePlayer(selectCurrent);
  const navigate = useNavigate();
  const t = useT();
  const show = useAppearance();
  const empty = status === "ready" && !favorites.length && !playlists.length && !history.length;
  // Every song in the library once: favorites, playlists and history.
  const everything = useMemo(() => {
    const seen = new Map<string, Track>();
    for (const tr of [...favorites, ...playlists.flatMap((p) => p.tracks), ...history]) if (!seen.has(tr.id)) seen.set(tr.id, tr);
    return [...seen.values()];
  }, [favorites, playlists, history]);
  const resume = current ?? history[0];

  return (
    <div className="relative pb-8">
      {/* Slow violet light behind the greeting, fading into the page. */}
      <div className="aurora h-[460px] [mask-image:linear-gradient(to_bottom,black_40%,transparent)]">
        <i />
        <i />
        <i />
      </div>
      <PageHeader className="bg-bg/30!" />

      <div className="relative px-5 pt-2 pb-6 md:px-6 md:pt-8">
        <p className="text-[12px] font-bold tracking-[0.2em] text-accent-text uppercase">{t.time.greeting(new Date().getHours())}</p>
        <h1 className="mt-1 text-[32px] leading-[1.05] font-extrabold tracking-[-1.2px] md:text-5xl">{t.home.tagline}</h1>
      </div>

      <RecapBanner />

      {status === "loading" && <TrackListSkeleton rows={6} />}

      {empty && (
        <div className="card mx-4 flex flex-col items-start gap-5 rounded-[36px] p-6 md:mx-6 md:flex-row md:items-center md:p-8">
          <span className="grad grid size-16 shrink-0 place-items-center rounded-full">
            <LogoMark className="size-9" />
          </span>
          <div className="flex-1">
            <p className="text-xl font-bold tracking-tight">{t.home.startTitle}</p>
            <p className="mt-1 max-w-[52ch] text-sm text-fg-2">{t.home.startBody}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate(paths.search)}
            className="press grad flex h-12 items-center gap-2 rounded-full pr-6 pl-5 font-semibold shadow-[0_14px_40px_-10px_var(--accent)]"
          >
            <MagnifyingGlassIcon size={20} weight="bold" /> {t.common.searchMusic}
          </button>
        </div>
      )}

      {!empty && status === "ready" && (
        <div className="stagger relative flex flex-col gap-[22px]">
          {resume && <ContinueCard track={resume} current={!!current} onPlay={() => playList(history, 0)} />}

          {show.homeShortcuts && (
            <div className="grid grid-cols-[1.1fr_1fr] grid-rows-2 gap-2.5 px-4 md:px-6">
              <button
                type="button"
                onClick={() => everything.length && playList(shuffled(everything), 0)}
                className="press grad relative row-span-2 flex min-h-[184px] flex-col justify-between overflow-hidden rounded-[36px] p-5 text-left shadow-[0_24px_50px_-24px_var(--accent)]"
              >
                <span aria-hidden="true" className="absolute -top-14 -right-14 size-44 rounded-full border-[22px] border-white/12" />
                <ShuffleIcon size={30} weight="bold" className="relative" />
                <span className="relative">
                  <span className="block text-[21px] leading-tight font-bold tracking-tight">{t.home.shuffleAll}</span>
                  <span className="block text-[13px] opacity-80">{t.common.songs(everything.length)}</span>
                </span>
              </button>
              <Tile to={paths.favorites} label={t.nav.favorites} tone="fav" icon={<HeartIcon size={20} weight="fill" />} />
              <Tile to={paths.history} label={t.nav.recentlyPlayed} icon={<ClockCounterClockwiseIcon size={20} />} />
            </div>
          )}

          {show.homeShortcuts && playlists.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 md:px-6">
              {playlists.map((p) => (
                <Link
                  key={p.id}
                  to={paths.playlist(p.id)}
                  onClick={(e) => markFlight(`pl:${p.id}`, e.currentTarget.querySelector(".vinyl"))}
                  className="press card flex h-12 shrink-0 items-center gap-2.5 rounded-full pr-5 pl-1.5"
                >
                  <Vinyl src={p.tracks[0]?.thumb} className="size-9" />
                  <span className="max-w-[9rem] truncate text-[14px] font-semibold">{p.name}</span>
                </Link>
              ))}
            </div>
          )}

          {show.homeRecent && history.length > 0 && (
            <section className="flex flex-col gap-3.5">
              <SectionHead icon={<SparkleIcon size={15} weight="fill" />} title={t.nav.recentlyPlayed} to={paths.history} />
              <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:scroll-px-6 md:px-6">
                {history.slice(0, 10).map((tr, i) => (
                  <RecentDisc key={tr.id} track={tr} onPlay={() => playList(history, i)} />
                ))}
              </div>
            </section>
          )}

          {show.homeFavorites && favorites.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHead icon={<HeartIcon size={15} weight="fill" />} title={t.home.yourFavorites} to={paths.favorites} />
              <div className="px-2 md:px-3">
                <TrackList tracks={favorites.slice(0, 5)} context={favorites} header={false} showAlbum={false} />
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
