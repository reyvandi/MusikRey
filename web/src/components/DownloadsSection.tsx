import { DownloadSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link } from "react-router";
import { useT } from "../i18n";
import { formatBytes, removeAllDownloads, totalBytes, useDownloads } from "../lib/downloads";
import { paths } from "../lib/routes";
import { useAppearance } from "../stores/appearance";
import { useUi } from "../stores/ui";

/** MusicRey, Settings (iPhone): how much the downloads take, a way to them, and deleting them all. */
export function DownloadsSection() {
  const t = useT();
  const items = useDownloads((s) => s.items);
  const lastError = useDownloads((s) => s.lastError);
  const debug = useAppearance((s) => s.debug);
  const setSettingsOpen = useUi((s) => s.setSettingsOpen);
  const [confirming, setConfirming] = useState(false);
  const count = Object.keys(items).length;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium text-fg-3">{t.downloads.settingsTitle}</h3>
      <div className="card flex flex-col gap-3 rounded-[22px] p-4">
        <Link to={paths.downloads} onClick={() => setSettingsOpen(false)} className="flex items-center gap-3">
          <span className="grad grid size-10 shrink-0 place-items-center rounded-full">
            <DownloadSimpleIcon size={18} weight="bold" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{t.downloads.title}</span>
            <span className="block text-[13px] text-fg-2 tabular-nums">{t.downloads.used(formatBytes(totalBytes(items)), count)}</span>
          </span>
        </Link>
        {count > 0 && (
          <button
            type="button"
            onClick={() => {
              if (!confirming) return setConfirming(true);
              setConfirming(false);
              void removeAllDownloads();
            }}
            onBlur={() => setConfirming(false)}
            className="flex h-10 items-center justify-center gap-2 rounded-full bg-danger/12 text-sm font-semibold text-danger"
          >
            <TrashIcon size={16} /> {confirming ? t.downloads.deleteAllConfirm : t.downloads.deleteAll}
          </button>
        )}
        {debug && lastError && <p className="text-[11px] break-words text-fg-3">debug download: {lastError}</p>}
      </div>
    </section>
  );
}
