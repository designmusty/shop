import { cn } from "@/lib/utils";

interface RoofSilhouetteProps {
  className?: string;
}

/**
 * Decorative architectural eaves beneath the RoofHeader.
 *
 * Purely visual — `aria-hidden`, no interactivity. The shallow ~9.5° slope
 * (see `.roof-eaves` in globals.css) is produced by a clip-path on THIS
 * element. The clip is never applied to the header itself, which would
 * cut off the cart badge and focus rings.
 *
 * Degrades to a flat strip where clip-path polygons are unsupported.
 */
export function RoofSilhouette({ className }: RoofSilhouetteProps) {
  return <div aria-hidden className={cn("roof-eaves h-4 w-full bg-roof-cream", className)} />;
}
