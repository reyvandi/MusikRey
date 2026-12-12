import type { ArtistCard, Track } from "./types";

/**
 * MusicRey: when a Songs search is really an artist's name ("sal priadi"), show that artist's songs only, instead of
 * YouTube Music's mix of similar songs by other people. Pure functions, so they can be tested on their own.
 */

/** Lowercase, accent-free, letters and digits only, single spaces: "Sal Priadi!" → "sal priadi". */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Whether the query names this artist: the same words, or nearly (a typed prefix of a long name counts). */
export function queryNamesArtist(query: string, artistName: string): boolean {
  const q = norm(query);
  const a = norm(artistName);
  if (!q || !a) return false;
  if (q === a) return true;
  const [short, long] = q.length <= a.length ? [q, a] : [a, q];
  if (short.length < 4 || !long.startsWith(short)) return false;
  // Whole words ("denny caknan" vs "Denny Caknan Official"): at least half the name.
  if (long[short.length] === " ") return short.length / long.length >= 0.5;
  // Mid-word: a query missing the last letters of a long name ("sal pria" for "Sal Priadi").
  return short.length / long.length >= 0.75;
}

/** The people credited on a track: "A, B & C feat. D" → ["a", "b", "c", "d"]. */
export function creditsOf(artist: string): string[] {
  return artist
    .split(/,|&|\+|\s+x\s+|\bfeat\.?|\bft\.?|\bwith\b|\bdan\b/i)
    .map(norm)
    .filter(Boolean);
}

/** Whether `artistName` is one of the people on the track (title credits count too: "Song (feat. Sal Priadi)"). */
export function byArtist(track: Track, artistName: string): boolean {
  const a = norm(artistName);
  if (!a) return false;
  if (creditsOf(track.artist).includes(a)) return true;
  const featured = /\((?:feat\.?|ft\.?|with)\s+([^)]+)\)/i.exec(track.title)?.[1];
  return !!featured && creditsOf(featured).includes(a);
}

export interface ArtistFocus {
  artist: ArtistCard;
  tracks: Track[];
  fromSearch: number;
  fromTop: number;
}

/**
 * The artist's songs for a Songs search, or null when the query isn't an artist's name (or too few songs match).
 * `searchResults` keeps YouTube Music's order first; the artist's top songs fill in after, without duplicates.
 */
export function focusOnArtist(query: string, artists: ArtistCard[], searchResults: Track[], topSongs: Track[]): ArtistFocus | null {
  const artist = artists[0];
  if (!artist || !queryNamesArtist(query, artist.name)) return null;
  const mine = searchResults.filter((t) => byArtist(t, artist.name));
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const tracks: Track[] = [];
  for (const t of [...mine, ...topSongs]) {
    const title = norm(t.title.replace(/\(.*?\)|\[.*?\]/g, " "));
    if (seenIds.has(t.id) || (title && seenTitles.has(title))) continue;
    seenIds.add(t.id);
    if (title) seenTitles.add(title);
    tracks.push(t);
  }
  if (tracks.length < 2) return null;
  return { artist, tracks, fromSearch: mine.length, fromTop: tracks.length - mine.length };
}
