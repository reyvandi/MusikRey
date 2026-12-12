import { cn } from "../lib/format";

/** The Musike mark: three equalizer bars forming an M. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g fill="currentColor">
        <rect x="10" y="10" width="8" height="28" rx="4" />
        <rect x="20" y="10" width="8" height="16" rx="4" />
        <rect x="30" y="10" width="8" height="28" rx="4" />
      </g>
    </svg>
  );
}

/** MusicRey's mark: a small record in the accent gradient. */
export function VinylMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("grad relative grid shrink-0 place-items-center rounded-full shadow-[0_6px_18px_-6px_var(--accent)]", className)}>
      <span className="size-[34%] rounded-full bg-bg" />
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <VinylMark className="size-8" />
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
