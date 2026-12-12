import { create } from "zustand";
import { accentCss, DEFAULT_ACCENT, isHex } from "../lib/accent";
import { DEFAULT_PALETTE, findPalette, isPaletteId, type PaletteId } from "../palettes";
import { useUi } from "./ui";

/** How the app looks and what it shows, per device. The Now Playing panel lives in the UI store (it has a button too). */
export interface Appearance {
  accent: string;
  /** A theme palette from palettes.ts, or "default" for Musike's own look. */
  palette: PaletteId;
  sidebarPlaylists: boolean;
  compactSidebar: boolean;
  albumColumn: boolean;
  texture: boolean;
  /** MusicRey: show debug details (e.g. under search results). */
  debug: boolean;
  homeShortcuts: boolean;
  homeRecent: boolean;
  homeFavorites: boolean;
}

export const DEFAULT_APPEARANCE: Appearance = {
  accent: DEFAULT_ACCENT,
  palette: DEFAULT_PALETTE,
  sidebarPlaylists: true,
  compactSidebar: false,
  albumColumn: true,
  texture: true,
  debug: false,
  homeShortcuts: true,
  homeRecent: true,
  homeFavorites: true,
};

/** Ready-made accents. "volt" is MusicRey's own violet (the id stays for saved settings); "sky" now holds the original Volt. */
export const ACCENTS = [
  { id: "volt", color: DEFAULT_ACCENT },
  { id: "mint", color: "#34d399" },
  { id: "aqua", color: "#22d3ee" },
  { id: "sky", color: "#c3ec52" },
  { id: "violet", color: "#5b7cff" },
  { id: "pink", color: "#f472b6" },
  { id: "coral", color: "#fb7c5c" },
  { id: "amber", color: "#fbbf24" },
] as const;

const KEY = "musike:appearance";
// The accent CSS itself, so index.html can apply it before the app loads (no flash of the default colour).
const CSS_KEY = "musike:accent-css";
// The palette's id and base theme, so index.html can set data-palette and data-theme before the app loads.
const PALETTE_KEY = "musike:palette";

/** Keeps only known keys with the right types: the value may come from an old version or a backup file. */
export function cleanAppearance(input: unknown): Appearance {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Appearance = { ...DEFAULT_APPEARANCE };
  if (isHex(v.accent)) out.accent = v.accent.toLowerCase();
  if (isPaletteId(v.palette)) out.palette = v.palette;
  for (const k of Object.keys(DEFAULT_APPEARANCE) as (keyof Appearance)[]) {
    if (k !== "accent" && k !== "palette" && typeof v[k] === "boolean") (out[k] as boolean) = v[k];
  }
  return out;
}

// Before MusicRey the default accent was Volt (#c3ec52), saved as the accent of everyone who never picked one.
// Read once as "default", so an update lands on MusicRey's blue; Volt stays one tap away in Settings.
const OLD_DEFAULT_ACCENT = "#c3ec52";
const MIGRATED_KEY = "musicrey:accent-migrated";

function read(): Appearance {
  try {
    const a = cleanAppearance(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
    if (!localStorage.getItem(MIGRATED_KEY)) {
      localStorage.setItem(MIGRATED_KEY, "1");
      if (a.accent === OLD_DEFAULT_ACCENT) a.accent = DEFAULT_ACCENT;
    }
    return a;
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

/**
 * Sets data-palette on <html>. A palette is built on one theme, so picking it also switches Dark/Light
 * (through the UI store: that keeps the saved theme, the desktop window buttons and the Android bars in step).
 */
function applyPalette(id: PaletteId) {
  const root = document.documentElement;
  const palette = findPalette(id);
  const changed = (root.dataset.palette ?? DEFAULT_PALETTE) !== (palette?.id ?? DEFAULT_PALETTE);
  if (palette) root.dataset.palette = palette.id;
  else delete root.dataset.palette;
  if (palette && useUi.getState().theme !== palette.mode) useUi.getState().setTheme(palette.mode);
  // The browser and status bar colour follows the palette's background (setTheme only knows Musike's own two).
  // Next frame: at startup the stylesheet may not be in yet (dev server).
  if (palette || changed) {
    requestAnimationFrame(() => {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
    });
  }
}

/** Applies what CSS needs: the accent colours, the palette and two switches read by stylesheets (compact rail, texture). */
function apply(a: Appearance) {
  const root = document.documentElement;
  const custom = a.accent !== DEFAULT_ACCENT;
  let style = document.getElementById("musike-accent");
  if (custom) {
    style ??= Object.assign(document.createElement("style"), { id: "musike-accent" });
    style.textContent = accentCss(a.accent);
    document.head.appendChild(style);
  } else {
    style?.remove();
  }
  if (a.compactSidebar) root.dataset.rail = "compact";
  else delete root.dataset.rail;
  if (a.texture) delete root.dataset.texture;
  else root.dataset.texture = "off";
  applyPalette(a.palette);
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
    if (custom) localStorage.setItem(CSS_KEY, accentCss(a.accent));
    else localStorage.removeItem(CSS_KEY);
    const palette = findPalette(a.palette);
    if (palette) localStorage.setItem(PALETTE_KEY, JSON.stringify({ id: palette.id, mode: palette.mode }));
    else localStorage.removeItem(PALETTE_KEY);
  } catch {
    /* private mode */
  }
}

interface AppearanceState extends Appearance {
  set: (patch: Partial<Appearance>) => void;
  reset: () => void;
}

const initial = read();
apply(initial);

export const useAppearance = create<AppearanceState>((set, get) => ({
  ...initial,
  set: (patch) => {
    const { set: _s, reset: _r, ...current } = get();
    const next = cleanAppearance({ ...current, ...patch });
    apply(next);
    set(next);
  },
  reset: () => {
    apply(DEFAULT_APPEARANCE);
    set({ ...DEFAULT_APPEARANCE });
  },
}));

// Picking Dark or Light in Settings while a palette built on the other theme is on: back to Musike's own look.
useUi.subscribe((s, prev) => {
  if (s.theme === prev.theme) return;
  const palette = findPalette(document.documentElement.dataset.palette);
  if (palette && palette.mode !== s.theme) useAppearance.getState().set({ palette: DEFAULT_PALETTE });
});

/** The current preferences without the store's functions (for backups). */
export function currentAppearance(): Appearance {
  const { set: _s, reset: _r, ...a } = useAppearance.getState();
  return a;
}
