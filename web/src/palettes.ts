/**
 * Daftar palette tema Musike (kustom). Pemilih palette di Settings membaca daftar ini otomatis.
 *
 * Setiap entri di PALETTES harus punya blok CSS dengan id yang sama di palettes.css:
 *   :root[data-palette="<id>"] { --bg: ...; --surface-1: ...; ... }
 */

export type PaletteMode = "dark" | "light";

export interface Palette {
  /** Id unik: huruf kecil, angka, dan tanda minus saja. Sama persis dengan [data-palette="..."] di palettes.css. */
  id: string;
  /** Nama yang tampil di pemilih palette. */
  name: string;
  /** Mode dasar. Memilih palette ini juga mengganti tema aplikasi (Gelap/Terang) ke mode ini. */
  mode: PaletteMode;
  /** Warna lingkaran contoh di pemilih, dibagi rata searah jarum jam. Saran: latar, permukaan, teks, aksen. */
  swatch: readonly string[];
}

export const PALETTES = [
  {
    id: "contoh-gelap",
    name: "Contoh Gelap",
    mode: "dark",
    swatch: ["#0b0c0f", "#20232b", "#eceef2", "#c3ec52"],
  },
  {
    id: "contoh-terang",
    name: "Contoh Terang",
    mode: "light",
    swatch: ["#e9ebef", "#ffffff", "#12141a", "#c3ec52"],
  },

  {
    id: "orbit",
    name: "Orbit",
    mode: "dark",
    swatch: ["#08070c", "#28233a", "#c084fc", "#f472b6"],
  },
] as const satisfies readonly Palette[];

/* ----- Di bawah ini tidak perlu diubah saat menambah palette. ----- */

/** Tampilan asli Musike: tanpa data-palette, mengikuti pilihan Gelap/Terang di Settings. */
export const DEFAULT_PALETTE = "default" as const;
/** Lingkaran contoh untuk pilihan default: gelap asli, terang asli, Volt. */
export const DEFAULT_SWATCH: readonly string[] = ["#0b0c0f", "#e9ebef", "#c3ec52"];

export type PaletteId = typeof DEFAULT_PALETTE | (typeof PALETTES)[number]["id"];

const LIST: readonly Palette[] = PALETTES;

/** The palette with this id, or undefined for "default" and unknown ids. */
export const findPalette = (id: string | undefined): Palette | undefined => LIST.find((p) => p.id === id);

export const isPaletteId = (v: unknown): v is PaletteId =>
  v === DEFAULT_PALETTE || (typeof v === "string" && LIST.some((p) => p.id === v));

