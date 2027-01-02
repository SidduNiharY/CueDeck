import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--rgb-canvas) / <alpha-value>)",
        sidebar: "rgb(var(--rgb-sidebar) / <alpha-value>)",
        surface: "rgb(var(--rgb-surface) / <alpha-value>)",
        "surface-hover": "rgb(var(--rgb-surface-hover) / <alpha-value>)",
        elevated: "rgb(var(--rgb-elevated) / <alpha-value>)",
        muted: "rgb(var(--rgb-muted) / <alpha-value>)",
        sepia: "var(--bg-sepia)",
        "ink-primary": "rgb(var(--rgb-ink-primary) / <alpha-value>)",
        "ink-secondary": "rgb(var(--rgb-ink-secondary) / <alpha-value>)",
        "ink-tertiary": "rgb(var(--rgb-ink-tertiary) / <alpha-value>)",
        "ink-sepia": "var(--ink-sepia)",
        accent: "rgb(var(--rgb-accent) / <alpha-value>)",
        "accent-hover": "rgb(var(--rgb-accent-hover) / <alpha-value>)",
        "accent-soft": "var(--accent-soft)",
        hairline: "var(--border-hairline)",
        "border-strong": "var(--border-strong)",
        subtle: "var(--border-subtle)",
        youtube: "var(--brand-youtube)",
        linkedin: "var(--brand-linkedin)",
        blog: "var(--brand-blog)",
        xbrand: "var(--brand-x)",
        other: "var(--brand-other)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-newsreader)", "Georgia", "Cambria", "serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        card: "14px",
        modal: "16px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        floating: "var(--shadow-floating)",
        popover: "var(--shadow-popover)",
      },
    },
  },
  plugins: [],
};

export default config;
