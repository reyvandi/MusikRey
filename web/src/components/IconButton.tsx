import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/format";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  size?: "sm" | "md" | "lg";
}

const sizes = { sm: "size-8", md: "size-10", lg: "size-11" };

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { label, active, size = "md", className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full transition-[transform,color,background-color] duration-300 ease-[var(--ease-spring)]",
        "hover:bg-surface-3 active:scale-[0.88] active:duration-100 disabled:pointer-events-none disabled:opacity-35",
        active ? "text-accent-text" : "text-fg-2 hover:text-fg",
        sizes[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

/** The primary play button: a disc in the accent gradient, with a glow that breathes while music plays. */
export const PlayDisc = forwardRef<HTMLButtonElement, Omit<Props, "active"> & { px?: number; playing?: boolean }>(function PlayDisc(
  { label, className, children, px = 48, playing = false, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      style={{ width: px, height: px }}
      className={cn(
        "relative isolate grid shrink-0 place-items-center rounded-full text-accent-ink",
        "transition-transform duration-300 ease-[var(--ease-spring)]",
        "hover:scale-[1.04] active:scale-[0.92] active:duration-100 disabled:opacity-40",
        playing && "playing",
        className,
      )}
      {...rest}
    >
      {px >= 56 && <span className="play-glow" />}
      <span
        className="absolute inset-0 rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_10px_30px_-8px_var(--accent)]"
        style={{ background: "var(--accent-grad)" }}
      />
      <span className="relative grid place-items-center">{children}</span>
    </button>
  );
});
