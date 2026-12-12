import { ClockCounterClockwiseIcon, DatabaseIcon, DownloadSimpleIcon, HeartIcon, ListIcon, PlusIcon } from "@phosphor-icons/react";
import type React from "react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Vinyl } from "../components/Artwork";
import { Cover } from "../components/Cover";
import { NamePlaylistDialog } from "../components/Dialogs";
import { PageHeader } from "../components/Page";
import { useT } from "../i18n";
import { paths } from "../lib/routes";
import { markFlight } from "../lib/flight";
import { downloadsAvailable, formatBytes, totalBytes, useDownloads } from "../lib/downloads";
import { IconButton } from "../components/IconButton";
import { useLibrary } from "../stores/library";
import { useUi } from "../stores/ui";

function SmallTile({ to, icon, name, sub }: { to?: string; icon: React.ReactNode; name: string; sub: string }) {
  const body = (
    <>
      <span className="grid size-11 place-items-center rounded-full bg-[var(--card-2)] text-fg-2">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[16px] font-bold tracking-tight">{name}</span>
        <span className="block truncate text-[13px] text-fg-2">{sub}</span>
      </span>
    </>
  );
  const cls = "press card flex flex-col justify-between gap-6 rounded-[30px] p-4 text-left";
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default function Library() {
  const { favorites, playlists, history, createPlaylist } = useLibrary();
  const [creating, setCreating] = useState(false);
  const downloads = useDownloads((s) => s.items);
  const setSettingsOpen = useUi((s) => s.setSettingsOpen);
  const navigate = useNavigate();
  const t = useT();

  return (
    <div className="pb-8">
      <PageHeader
        title={t.nav.library}
        actions={
          <>
            <IconButton label={t.library.backup} onClick={() => setSettingsOpen(true)} className="card">
              <DatabaseIcon size={19} />
            </IconButton>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="press grad flex h-10 items-center gap-1.5 rounded-full pr-4 pl-3 text-sm font-semibold shadow-[0_10px_28px_-10px_var(--accent)]"
            >
              <PlusIcon size={17} weight="bold" /> <span className="hidden sm:inline">{t.nav.newPlaylist}</span>
              <span className="sm:hidden">{t.library.newShort}</span>
            </button>
          </>
        }
      />

      <div className="stagger flex flex-col gap-2.5 px-4 pt-2 md:px-6">
        {/* Bento: Favorites large, history and playlists beside it. */}
        <div className="grid grid-cols-[1.15fr_1fr] gap-2.5">
          <Link
            to={paths.favorites}
            className="press fav-grad relative row-span-2 flex min-h-[236px] flex-col justify-between overflow-hidden rounded-[36px] p-5 text-white shadow-[0_24px_50px_-24px_#ff4d8d]"
          >
            <span aria-hidden="true" className="absolute -right-16 -bottom-16 size-52 rounded-full border-[26px] border-white/10" />
            <span className="relative grid size-11 place-items-center rounded-full bg-white/20">
              <HeartIcon size={20} weight="fill" />
            </span>
            <span className="relative">
              <span className="block text-[24px] leading-tight font-bold tracking-tight">{t.nav.favorites}</span>
              <span className="block text-[13px] text-white/80">{t.common.tracks(favorites.length)}</span>
            </span>
          </Link>
          <SmallTile to={paths.history} icon={<ClockCounterClockwiseIcon size={19} />} name={t.nav.recentlyPlayed} sub={t.common.tracks(history.length)} />
          <SmallTile icon={<ListIcon size={19} />} name={t.library.playlists} sub={t.library.playlistsCount(playlists.length)} />
        </div>

        {downloadsAvailable && (
          <Link to={paths.downloads} className="press card flex items-center gap-4 rounded-[30px] p-3.5">
            <span className="grad grid size-14 shrink-0 place-items-center rounded-full shadow-[0_10px_24px_-10px_var(--accent)]">
              <DownloadSimpleIcon size={24} weight="bold" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-bold tracking-tight">{t.downloads.title}</span>
              <span className="block truncate text-[13px] text-fg-2 tabular-nums">
                {t.downloads.used(formatBytes(totalBytes(downloads)), Object.keys(downloads).length)}
              </span>
            </span>
          </Link>
        )}
        <Link to={paths.recap} className="press card flex items-center gap-4 rounded-[30px] p-3.5">
          <span className="relative size-14 shrink-0 rounded-full bg-[conic-gradient(from_0deg,#c084fc,#f472b6,#fb923c,#34d399,#22d3ee,#c084fc)]">
            <span className="absolute inset-[38%] rounded-full bg-bg" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[16px] font-bold tracking-tight">{t.recap.entry(new Date().getFullYear())}</span>
            <span className="block truncate text-[13px] text-fg-2">{t.recap.entrySub}</span>
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-2.5 px-4 pt-7 pb-3 md:px-6">
        <span className="grid size-8 place-items-center rounded-full bg-[var(--card-2)] text-accent-text">
          <ListIcon size={15} />
        </span>
        <h2 className="text-[20px] font-bold">{t.library.playlists}</h2>
      </div>

      {playlists.length === 0 ? (
        <p className="px-4 text-sm text-fg-2 md:px-6">{t.library.noPlaylists}</p>
      ) : (
        <ul className="stagger grid grid-cols-2 gap-x-4 gap-y-6 px-4 md:grid-cols-4 md:px-6 xl:grid-cols-6">
          {playlists.map((p) => (
            <li key={p.id}>
              <Link
                to={paths.playlist(p.id)}
                onClick={(e) => markFlight(`pl:${p.id}`, e.currentTarget.querySelector(".vinyl"))}
                className="press flex flex-col items-center gap-3 text-center"
              >
                <Vinyl grooves className="aspect-square w-full shadow-[0_20px_40px_-20px_rgb(0_0_0/0.85)]">
                  <Cover kind="playlist" tracks={p.tracks} iconSize={36} className="size-full" />
                </Vinyl>
                <span className="w-full min-w-0">
                  <span className="block truncate text-[15px] font-bold tracking-tight">{p.name}</span>
                  <span className="block truncate text-[13px] text-fg-2">{t.common.tracks(p.tracks.length)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <NamePlaylistDialog
        open={creating}
        title={t.nav.newPlaylist}
        action={t.library.create}
        onClose={() => setCreating(false)}
        onSubmit={async (name) => {
          const p = await createPlaylist(name);
          setCreating(false);
          if (p) navigate(paths.playlist(p.id));
        }}
      />
    </div>
  );
}
