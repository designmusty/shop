import { cn } from "@/lib/utils";

type LogoSize = "sm" | "md" | "lg";

interface AlloMarcheLogoProps {
  /** Visual scale. Every size keeps "Marché" large enough for WCAG AAA-large. */
  size?: LogoSize;
  className?: string;
}

const sizeClasses: Record<LogoSize, string> = {
  sm: "text-xl", // 20px
  md: "text-2xl", // 24px
  lg: "text-3xl", // 30px
};

/**
 * AlloMarché typographic wordmark.
 *
 * The brand signature is the type contrast: "Allo" set in Fraunces (serif,
 * `font-display`) against "Marché" in Inter (sans, bold). A single small
 * gold dot between the two words is the only accent.
 *
 * Contrast: "Marché" uses `roof.primary` (#DA291C ≈ 4.6:1 on a light
 * ground) — this clears WCAG AAA only for LARGE text (≥18.66px bold).
 * Every `size` keeps it at/above that threshold. Never reuse this
 * red-on-light pairing for body or UI text.
 *
 * No hooks → safe to render in any (server or client) tree.
 */
export function AlloMarcheLogo({ size = "md", className }: AlloMarcheLogoProps) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline leading-none tracking-tight",
        sizeClasses[size],
        className,
      )}
    >
      <span className="sr-only">AlloMarché</span>
      <span aria-hidden className="font-display font-semibold text-roof-ink">
        Allo
      </span>
      <span
        aria-hidden
        className="mx-[0.14em] inline-block h-[0.2em] w-[0.2em] self-center rounded-full bg-roof-beam"
      />
      <span aria-hidden className="font-sans font-bold text-roof-primary">
        Marché
      </span>
    </span>
  );
}
