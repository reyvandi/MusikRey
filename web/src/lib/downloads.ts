import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { create } from "zustand";
import { getLang, getT } from "../i18n";
import { toast } from "../stores/ui";
import type { Track } from "./types";

/**
 * MusicRey: tracks downloaded for offline listening (iPhone). The files live on the native side
 * (MusicReyDownloads in ios/App/App/MusikeYouTube.swift); this store keeps which tracks they are, their size and the
 * progress of running downloads. Playing a downloaded track needs nothing here: the native resolver answers with the
 * local file before it tries the network.
 */

interface Bridge {
  postMessage(message: unknown): void;
}

const bridge = (globalThis as { webkit?: { messageHandlers?: { musicreyDownload?: Bridge } } }).webkit?.messageHandlers
  ?.musicreyDownload;

/** Android keeps the files with @capacitor/filesystem in the app's own data folder; the web code does the work. */
const android = Capacitor.getPlatform() === "android";

/** Downloads exist in the iPhone app (the bridge is there) and the Android app. */
export const downloadsAvailable = !!bridge || android;

export interface DownloadEntry {
  track: Track;
  bytes: number;
  at: number;
}

/** 0…1 while downloading, "queued" while waiting its turn, "error" when the last try failed. */
export type DownloadProgress = number | "queued" | "error";

interface State {
  items: Record<string, DownloadEntry>;
  progress: Record<string, DownloadProgress>;
  /** The last failure, for Settings → Layout → Debug info. */
  lastError: string | null;
}

const KEY = "musicrey:downloads";

function load(): Record<string, DownloadEntry> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, DownloadEntry>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export const useDownloads = create<State>(() => ({ items: load(), progress: {}, lastError: null }));

useDownloads.subscribe((s, prev) => {
  if (s.items === prev.items) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(s.items));
  } catch {
    /* storage full or unavailable: the files are still there, the next sync restores what it can */
  }
});

// --- the native bridge ---

interface Reply {
  ok?: boolean;
  error?: string;
  tried?: string;
  bytes?: number;
  items?: { id: string; bytes: number }[];
}

const pending = new Map<number, (reply: Reply) => void>();
let sequence = 0;

const g = globalThis as {
  __musicreyDownload?: (req: number, reply: Reply) => void;
  __musicreyDownloadProgress?: (id: string, fraction: number) => void;
};
g.__musicreyDownload = (req, reply) => {
  const done = pending.get(req);
  if (!done) return;
  pending.delete(req);
  done(reply);
};
g.__musicreyDownloadProgress = (id, fraction) => {
  useDownloads.setState((s) => ({ progress: { ...s.progress, [id]: Math.max(0, Math.min(1, fraction)) } }));
};

// --- Android: the same four operations, with Filesystem instead of a native bridge ---

const DIR = "musicrey/downloads";
const where = { directory: Directory.Data };
const fileOf = (id: string) => `${DIR}/${id}.audio`;

async function androidDownload(id: string): Promise<Reply> {
  // Circular at load time otherwise (streams.ts reads this store).
  const { resolveAudio } = await import("../native/streams");
  let resolved;
  try {
    resolved = await resolveAudio(id, { skipLocal: true });
  } catch (e) {
    return { error: (e as Error).message, tried: "resolve" };
  }
  const path = fileOf(id);
  const partial = `${path}.part`;
  const listener = await Filesystem.addListener("progress", (p) => {
    if (p.url === resolved.url && p.contentLength > 0) g.__musicreyDownloadProgress?.(id, p.bytes / p.contentLength);
  });
  try {
    await Filesystem.downloadFile({ url: resolved.url, path: partial, ...where, recursive: true, progress: true });
    await Filesystem.rename({ from: partial, to: path, ...where, toDirectory: Directory.Data });
    const { size } = await Filesystem.stat({ path, ...where });
    if (!size) throw new Error("Empty file");
    return { ok: true, bytes: size };
  } catch (e) {
    await Filesystem.deleteFile({ path: partial, ...where }).catch(() => {});
    return { error: (e as Error).message || "Download failed", tried: "android" };
  } finally {
    void listener.remove();
  }
}

async function androidCall(op: string, extra: Record<string, unknown>): Promise<Reply> {
  const id = String(extra.id ?? "");
  if (op === "download") return androidDownload(id);
  if (op === "delete") {
    await Filesystem.deleteFile({ path: fileOf(id), ...where }).catch(() => {});
    return { ok: true };
  }
  if (op === "deleteAll") {
    await Filesystem.rmdir({ path: DIR, ...where, recursive: true }).catch(() => {});
    return { ok: true };
  }
  // list
  try {
    const { files } = await Filesystem.readdir({ path: DIR, ...where });
    return {
      ok: true,
      items: files.filter((f) => f.name.endsWith(".audio")).map((f) => ({ id: f.name.slice(0, -6), bytes: f.size })),
    };
  } catch {
    return { ok: true, items: [] };
  }
}

/** Android: a downloaded track's file as a URL the web view's audio element can play (and seek), or null. */
export async function localAudioUrl(id: string): Promise<string | null> {
  if (!android || !useDownloads.getState().items[id]) return null;
  try {
    const { uri } = await Filesystem.getUri({ path: fileOf(id), ...where });
    return Capacitor.convertFileSrc(uri);
  } catch {
    return null;
  }
}

function call(op: string, extra: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<Reply> {
  if (android) return androidCall(op, extra);
  return new Promise((resolve, reject) => {
    if (!bridge) {
      reject(new Error("Downloads are only available in the iPhone app"));
      return;
    }
    const req = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(req);
      reject(new Error("The download took too long"));
    }, timeoutMs);
    pending.set(req, (reply) => {
      clearTimeout(timer);
      resolve(reply);
    });
    bridge.postMessage({ req, op, ...extra });
  });
}

// --- the queue: one download at a time, so each one gets the whole connection ---

const queue: Track[] = [];
let running = false;

function setProgress(id: string, value: DownloadProgress | undefined) {
  useDownloads.setState((s) => {
    const progress = { ...s.progress };
    if (value === undefined) delete progress[id];
    else progress[id] = value;
    return { progress };
  });
}

async function run() {
  if (running) return;
  running = true;
  let failures = 0;
  while (queue.length) {
    const track = queue.shift()!;
    setProgress(track.id, 0);
    try {
      const reply = await call("download", { id: track.id, lang: getLang() }, 10 * 60_000);
      if (reply.error) throw new Error(reply.tried ? `${reply.error} (${reply.tried})` : reply.error);
      useDownloads.setState((s) => ({
        items: { ...s.items, [track.id]: { track, bytes: reply.bytes ?? 0, at: Date.now() } },
      }));
      setProgress(track.id, undefined);
    } catch (e) {
      failures++;
      const message = (e as Error).message || String(e);
      console.warn("[MusicRey download]", track.id, message);
      useDownloads.setState({ lastError: `${track.title}: ${message}` });
      setProgress(track.id, "error");
    }
  }
  running = false;
  if (failures) toast(getT().downloads.failed(failures), "error");
}

/** Queues tracks that aren't downloaded (or downloading) yet. */
export function download(tracks: Track[]) {
  if (!downloadsAvailable) return;
  const { items, progress } = useDownloads.getState();
  let added = 0;
  for (const track of tracks) {
    const p = progress[track.id];
    if (items[track.id] || p === "queued" || typeof p === "number") continue;
    queue.push(track);
    setProgress(track.id, "queued");
    added++;
  }
  if (added) void run();
}

export async function removeDownload(id: string) {
  const i = queue.findIndex((t) => t.id === id);
  if (i >= 0) queue.splice(i, 1);
  try {
    await call("delete", { id });
  } catch {
    /* the entry goes anyway; a later sync drops leftovers */
  }
  useDownloads.setState((s) => {
    const items = { ...s.items };
    delete items[id];
    const progress = { ...s.progress };
    delete progress[id];
    return { items, progress };
  });
}

export async function removeAllDownloads() {
  queue.length = 0;
  try {
    await call("deleteAll");
  } catch {
    /* see removeDownload */
  }
  useDownloads.setState({ items: {}, progress: {} });
}

/** Matches the list with the files actually on the phone (an app reinstall or iOS may have removed some). */
export async function syncDownloads() {
  if (!downloadsAvailable) return;
  try {
    const reply = await call("list");
    const onDisk = new Map((reply.items ?? []).map((f) => [f.id, f.bytes]));
    useDownloads.setState((s) => {
      const items: Record<string, DownloadEntry> = {};
      for (const [id, entry] of Object.entries(s.items)) {
        const bytes = onDisk.get(id);
        if (bytes !== undefined) items[id] = { ...entry, bytes };
      }
      return { items };
    });
  } catch (e) {
    console.warn("[MusicRey download] sync failed", e);
  }
}

export const useIsDownloaded = (id: string) => useDownloads((s) => !!s.items[id]);

export const totalBytes = (items: Record<string, DownloadEntry>) =>
  Object.values(items).reduce((sum, e) => sum + (e.bytes || 0), 0);

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
