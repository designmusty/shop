import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px",
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        // `next/font/google` injects the Inter CSS variable in layout.tsx.
        // Tailwind picks it up here; falls back to system stacks if missing.
        sans: [
          "var(--font-inter)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        // Fraunces serif (Phase 8) — AlloMarché wordmark + display headings.
        display: ["var(--font-fraunces)", "ui-serif", "Georgia", "serif"],
      },
      colors: {
        // Swiss brand palette. Used by customer-facing surfaces only; admin
        // continues to use neutral grays so the role boundary stays visual.
        swiss: {
          red: "#DA291C", // Federal red (≈ Pantone 485)
          white: "#FFFFFF",
          ink: "#1B1B1B", // near-black text
          mist: "#F4F4F2", // page wash / subtle separators
          stone: "#9CA3AF", // tertiary text / muted borders
        },
        // Dietary / state badges (semantic, not brand).
        diet: {
          bio: "#15803D", // green-700
          halal: "#1D4ED8", // blue-700
          discount: "#DC2626", // red-600
        },
        // AlloMarché "roof" brand layer (Phase 8). Premium architectural
        // palette: one primary, one neutral ground, one ink, one gold accent.
        roof: {
          primary: "#DA291C", // Swiss red — large display type + CTA only
          cream: "#FAF7F2", // warm neutral page/header ground
          ink: "#0F172A", // body/UI text — ~17:1 on cream (WCAG AAA)
          beam: "#C8A14A", // gold accent — eaves line, hover
        },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        roof: "8px", // RoofHeader — fixed; never exceeds 12px
      },
      boxShadow: {
        // Single soft shadow for the RoofHeader (premium "eaves" impression).
        roof: "0 4px 8px rgba(15,23,42,0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
