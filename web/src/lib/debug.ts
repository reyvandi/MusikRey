import { create } from "zustand";

/**
 * MusicRey debug: what happened when the last track was resolved and played. Shown in the full player when
 * Settings → Layout → Debug info is on, and logged to the console as [MusicRey play].
 */
export interface PlaybackDebug {
  id: string;
  /** "native" (iOS Swift resolver), "in-app" (JavaScript clients) or "server" (yt-dlp on a computer). */
  source?: string;
  /** The YouTube client whose answer was used. */
  client?: string;
  /** Every client tried and what YouTube answered, e.g. "VISIONOS=LOGIN_REQUIRED, IOS=OK". */
  tried?: string;
  mime?: string;
  nativeError?: string;
  fallbackError?: string;
  /** Set when playback broke after the stream was resolved. */
  streamError?: string;
  /** Seconds between resolving and the stream breaking (a stream cut after a few MB fails early). */
  failedAfterSec?: number;
  resolvedAt?: number;
}

/** What the last lyrics lookup did (Settings → Layout → Debug info shows it in the lyrics view and the player). */
export interface LyricsDebugInfo {
  id: string;
  outcome: string;
  requests: number;
  notFound: number;
  errors: string[];
  transport: string;
}

export const usePlaybackDebug = create<{ playback: PlaybackDebug | null; lyrics: LyricsDebugInfo | null }>(() => ({
  playback: null,
  lyrics: null,
}));

export function noteLyrics(info: LyricsDebugInfo) {
  usePlaybackDebug.setState({ lyrics: info });
  console.info("[MusicRey lyrics]", JSON.stringify(info));
}

/** Records (merges) what happened to a track; a new id starts a fresh record. */
export function notePlayback(id: string, patch: Omit<Partial<PlaybackDebug>, "id">) {
  const prev = usePlaybackDebug.getState().playback;
  const next: PlaybackDebug = { ...(prev && prev.id === id ? prev : {}), id, ...patch };
  usePlaybackDebug.setState({ playback: next });
  console.info("[MusicRey play]", JSON.stringify(next));
}
