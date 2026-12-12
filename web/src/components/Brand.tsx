import { useId } from "react";
import { cn } from "../lib/format";

/**
 * MusicRey's mark: an R whose bowl is a record. `LogoMark` draws it in the accent gradient (it follows a custom accent);
 * the record's hole takes the page's background.
 */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="250 180 520 660" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`rg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <g fill={`url(#rg${id})`}>
        <rect x="274" y="200" width="112" height="624" rx="56" />
        <path d="M532 560 L712 800" stroke={`url(#rg${id})`} strokeWidth="112" strokeLinecap="round" />
        <circle cx="552" cy="400" r="200" />
      </g>
      <g fill="none" stroke="#000" strokeOpacity=".14" strokeWidth="5">
        <circle cx="552" cy="400" r="110" />
        <circle cx="552" cy="400" r="150" />
      </g>
      <circle cx="552" cy="400" r="64" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="8" />
      <circle cx="552" cy="400" r="36" fill="var(--bg)" />
    </svg>
  );
}

/** Kept for older callers: the same mark. */
export function VinylMark({ className }: { className?: string }) {
  return <LogoMark className={cn("shrink-0 drop-shadow-[0_6px_14px_rgb(192_132_252/0.45)]", className)} />;
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <VinylMark className="h-8 w-7" />
      <span className="text-[19px] font-bold tracking-tight">MusicRey</span>
    </span>
  );
}

/** The mark in motion: marks the track that is playing. */
export function Equalizer({ live, className }: { live: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex h-3.5 items-end gap-[2px]", live && "eq-live", className)}>
      <span className="eq-bar h-full w-[3px] rounded-full bg-accent-text" />
      <span className="eq-bar h-full w-[3px] rounded-full bg-accent-text" />
      <span className="eq-bar h-full w-[3px] rounded-full bg-accent-text" />
    </span>
  );
}
