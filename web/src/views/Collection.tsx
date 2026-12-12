import { CheckCircleIcon, CircleNotchIcon, DotsThreeIcon, DownloadSimpleIcon, MagnifyingGlassIcon, PauseIcon, PencilSimpleIcon, PlayIcon, ShuffleIcon, TrashIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useFlightIn } from "../lib/flight";
import { download, downloadsAvailable, formatBytes, removeDownload, totalBytes, useDownloads } from "../lib/downloads";
import { Cover, type CoverKind } from "../components/Cover";
import { Vinyl } from "../components/Artwork";
import { NamePlaylistDialog } from "../components/Dialogs";
import { IconButton } from "../components/IconButton";
import { Modal } from "../components/Modal";
import { EmptyState, PageHeader, CoverGlow } from "../components/Page";
import { Action } from "../components/Selection";
import { TrackList } from "../components/TrackList";
import { useT } from "../i18n";
import { cn, shuffled } from "../lib/format";
import { paths } from "../lib/routes";
import type { Track } from "../lib/types";
import { usePlayer } from "../player/player";
import { useLibrary } from "../stores/library";

interface Props {
  kind: CoverKind;
}

/** Playlist, Favorites and History share one layout. */
export default function Collection({ kind }: Props) {
  const { id } = useParams();
  const reduce = useReducedMotion();
  // The record flies in from where it was tapped (lib/flight.ts).
  const flight = useRef<HTMLDivElement>(null);
  useFlightIn(`pl:${kind === "playlist" ? id : kind}`, flight);
  // Parallax: the page's scroll (the <main> scroller) drives the hero record.
  const scrollY = useMotionValue(0);
  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const onScroll = () => scrollY.set(main.scrollTop);
    onScroll();
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => main.removeEventListener("scroll", onScroll);
  }, [scrollY]);
  const heroY = useTransform(scrollY, [0, 320], [0, 110]);
  const heroScale = useTransform(scrollY, [0, 320], [1, 0.8]);
  const heroOpacity = useTransform(scrollY, [0, 280], [1, 0.2]);
  const navigate = useNavigate();
  const lib = useLibrary();
  const playList = usePlayer((s) => s.playList);
  const toggle = usePlayer((s) => s.toggle);
  const queue = usePlayer((s) => s.queue);
  const status = usePlayer((s) => s.status);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const t = useT();

  const playlist = kind === "playlist" ? lib.playlists.find((p) => p.id === id) : undefined;
  const downloads = useDownloads((s) => s.items);
  const progress = useDownloads((s) => s.progress);
  const downloadedTracks = useMemo(
    () => (kind === "downloads" ? Object.values(downloads).sort((a, b) => b.at - a.at).map((e) => e.track) : []),
    [kind, downloads],
  );
  const tracks: Track[] =
    kind === "favorites"
      ? lib.favorites
      : kind === "history"
        ? lib.history
        : kind === "downloads"
          ? downloadedTracks
          : playlist?.tracks ?? [];
  const name =
    kind === "favorites"
      ? t.nav.favorites
      : kind === "history"
        ? t.nav.recentlyPlayed
        : kind === "downloads"
          ? t.downloads.title
          : playlist?.name ?? "";
  const label =
    kind === "playlist"
      ? t.collection.labelPlaylist
      : kind === "favorites"
        ? t.collection.labelFavorites
        : kind === "downloads"
          ? t.collection.labelDownloads
          : t.collection.labelHistory;
  // "Download all": how many of these are on the phone already, and whether any are still on their way.
  const downloadedCount = tracks.filter((tr) => downloads[tr.id]).length;
  const busy = tracks.some((tr) => progress[tr.id] === "queued" || typeof progress[tr.id] === "number");

  if (kind === "playlist" && !playlist) {
    if (lib.status !== "ready") return <PageHeader />;
    return (
      <>
        <PageHeader />
        <EmptyState
          icon={<MagnifyingGlassIcon size={28} />}
          title={t.collection.notFoundTitle}
          body={t.collection.notFoundBody}
          action={
            <Link to={paths.library} className="mt-2 h-11 rounded-full bg-surface-3 px-6 text-sm leading-[44px] font-medium">
              {t.collection.goToLibrary}
            </Link>
          }
        />
      </>
    );
  }

  const total = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
  // The queue holds exactly these tracks, so this collection is the current playback context.
  const isThisPlaying = tracks.length > 0 && queue.length === tracks.length && queue.every((t) => tracks.some((x) => x.id === t.id));
  const playing = isThisPlaying && (status === "playing" || status === "loading");

  return (
    <div className="pb-8">
      <PageHeader title={name} mobileOnly />

      <div className="relative">
        <CoverGlow src={tracks[0]?.thumb} />
        <div className="relative flex flex-col items-center gap-5 px-4 pt-4 pb-6 md:flex-row md:items-end md:gap-8 md:px-6 md:pt-10">
          {/* The playlist as a record, in soft concentric halos. Scrolling lifts it away a little slower (parallax). */}
          <motion.span style={reduce ? undefined : { y: heroY, scale: heroScale, opacity: heroOpacity }} className="relative grid size-[248px] shrink-0 place-items-center md:size-60">
            <span aria-hidden="true" className="absolute inset-0 rounded-full border border-[var(--line)]" />
            <span aria-hidden="true" className="absolute inset-[-18px] rounded-full border border-dashed border-[var(--line)] opacity-60" />
            <span aria-hidden="true" className="absolute top-[-5px] left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_2px_var(--accent)]" />
            <div ref={flight} className="rounded-full">
              <Vinyl grooves spinning={playing} speed="slow" className="size-[208px] shadow-[0_0_0_10px_rgb(255_255_255/0.035),0_0_0_22px_rgb(255_255_255/0.02),0_30px_60px_-18px_rgb(0_0_0/0.8)] md:size-52">
                <Cover kind={kind === "downloads" && tracks.length ? "playlist" : kind} tracks={tracks} iconSize={64} className="size-full" />
              </Vinyl>
            </div>
          </motion.span>
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center md:items-start md:text-left">
            <span className="text-[11px] font-bold tracking-[0.22em] text-accent-text uppercase">{label}</span>
            <h1 className="grad-text max-w-full pb-1 text-[34px] leading-[1.05] font-extrabold tracking-[-1.2px] break-words md:text-5xl lg:text-6xl">{name}</h1>
            <p className="text-[14px] text-fg-2 tabular-nums">
              {t.common.tracks(tracks.length)}
              {total > 0 && <> · {t.time.total(total)}</>}
              {downloadsAvailable && kind === "downloads" && tracks.length > 0 && <> · {formatBytes(totalBytes(downloads))}</>}
              {downloadsAvailable && kind !== "downloads" && downloadedCount > 0 && (
                <> · {t.downloads.progress(downloadedCount, tracks.length)}</>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2.5 px-4 pb-5 md:justify-start md:px-6">
        <button
          type="button"
          aria-label={playing ? t.common.pause : t.common.playX(name)}
          disabled={!tracks.length}
          onClick={() => (isThisPlaying ? toggle() : playList(tracks, 0))}
          className={cn("press grad flex h-12 items-center gap-2 rounded-full pr-6 pl-5 text-[15px] font-semibold shadow-[0_14px_40px_-10px_var(--accent)] disabled:opacity-40", playing && "playing")}
        >
          {playing ? <PauseIcon size={18} weight="fill" /> : <PlayIcon size={18} weight="fill" />}
          {playing ? t.common.pause : t.common.play}
        </button>
        <button
          type="button"
          disabled={!tracks.length}
          onClick={() => playList(shuffled(tracks), 0)}
          className="press card flex h-12 items-center gap-2 rounded-full pr-5 pl-4 text-[15px] font-semibold disabled:opacity-40"
        >
          <ShuffleIcon size={18} /> {t.collection.shuffle}
        </button>
        {downloadsAvailable && kind !== "downloads" && tracks.length > 0 && (
          <IconButton
            label={downloadedCount === tracks.length ? t.downloads.downloaded : t.downloads.downloadAll}
            size="lg"
            active={downloadedCount === tracks.length}
            disabled={busy}
            onClick={() => download(tracks)}
            className="card relative size-12!"
          >
            {busy ? (
              <CircleNotchIcon size={22} className="animate-spin" />
            ) : downloadedCount === tracks.length ? (
              <CheckCircleIcon size={22} weight="fill" />
            ) : (
              <DownloadSimpleIcon size={22} weight="bold" />
            )}
          </IconButton>
        )}
        {kind === "playlist" && (
          <IconButton label={t.collection.more} size="lg" onClick={() => setMoreOpen(true)} className="card size-12!">
            <DotsThreeIcon size={22} weight="bold" />
          </IconButton>
        )}
      </div>

      <div className="px-2 md:px-3">
        {tracks.length > 0 ? (
          <TrackList
            key={kind === "playlist" ? playlist?.id : kind}
            tracks={tracks}
            playlistId={playlist?.id}
            showAlbum
            selection={{
              noFavorite: kind === "favorites",
              extra:
                kind === "history"
                  ? undefined
                  : (chosen, done) => (
                      <Action
                        icon={<TrashIcon size={16} />}
                        label={t.selection.remove}
                        onClick={() => {
                          const ids = chosen.map((x) => x.id);
                          done();
                          if (kind === "favorites") void lib.removeFavorites(ids);
                          else if (kind === "downloads") for (const x of ids) void removeDownload(x);
                          else if (playlist) void lib.removeManyFromPlaylist(playlist.id, ids);
                        }}
                      />
                    ),
            }}
          />
        ) : (
          <EmptyState
            icon={<MagnifyingGlassIcon size={28} />}
            title={kind === "history" ? t.collection.emptyHistory : kind === "downloads" ? t.downloads.empty : t.collection.empty}
            body={
              kind === "favorites"
                ? t.collection.emptyFavoritesBody
                : kind === "downloads"
                  ? t.downloads.emptyBody
                  : kind === "history"
                  ? t.collection.emptyHistoryBody
                  : t.collection.emptyPlaylistBody
            }
            action={
              <Link to={paths.search} className="mt-2 h-11 rounded-full bg-accent px-6 text-sm leading-[44px] font-semibold text-accent-ink">
                {t.common.searchMusic}
              </Link>
            }
          />
        )}
      </div>

      {playlist && (
        <>
          <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={playlist.name}>
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setRenaming(true);
                }}
                className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-surface-3"
              >
                <PencilSimpleIcon size={18} className="text-fg-2" /> {t.collection.rename}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setConfirmDelete(true);
                }}
                className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-danger hover:bg-surface-3"
              >
                <TrashIcon size={18} /> {t.collection.deletePlaylist}
              </button>
            </div>
          </Modal>

          <NamePlaylistDialog
            open={renaming}
            initial={playlist.name}
            title={t.collection.renameTitle}
            action={t.collection.save}
            onClose={() => setRenaming(false)}
            onSubmit={(n) => {
              void lib.renamePlaylist(playlist.id, n);
              setRenaming(false);
            }}
          />

          <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t.collection.deleteTitle}>
            <p className="text-sm text-fg-2">
              {t.collection.deleteBody(playlist.name, playlist.tracks.length)}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-11 rounded-full px-5 text-sm font-medium text-fg-2 hover:text-fg">
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  void lib.deletePlaylist(playlist.id);
                  navigate(paths.library);
                }}
                className="h-11 rounded-full bg-danger px-6 text-sm font-semibold text-white"
              >
                {t.collection.delete}
              </button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
