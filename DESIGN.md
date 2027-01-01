# CueDeck — Design System & Product Experience Specification (`DESIGN.md`)

> **Aesthetic Direction: "Quiet Studio"**  
> Calm, editorial, tactile software for high-signal consumption — inspired by **Linear's** precision, **Readwise Reader's** typographic calm, **Craft's** tactile paper warmth, and **Arc's** thoughtful spatial polish.  
> Applies across **Next.js Web**, **Tauri v2 Desktop (macOS / Windows)**, **Expo Mobile (iOS / Android)**, and **WXT Browser Extension**.

---

## 1. Core Design Philosophy

1. **Content is the Hero, Chrome Whispers.** Technical talks, deep engineering essays, LinkedIn carousels, and X threads deserve a distraction-free studio. No algorithmic sidebars, no neon purple gradients, no KPI stat-card spam.
2. **Tactile Paper & Obsidian Ink.** Both Light and Dark themes are crafted with intentional warmth and restraint — never stark `#FFFFFF` blinding white or pure `#000000` harsh black.
3. **Unseen Details Compound.** Crisp `1px` hairline borders, subtle layered elevation, tabular monospace numerals on every duration/timestamp/shortcut, exact `scale(0.97)` press feedback, origin-aware popovers, and zero animation on high-frequency keyboard actions.
4. **Honest Dual-State Continuity.** Every card reserves a permanent cover image slot (WebP + blurhash shimmer placeholder or deterministic typographic cover) so layouts never jump as media enriches asynchronously.

---

## 2. Color System & Semantic Tokens

All surfaces, inks, and accents are exposed via CSS custom properties (`:root` / `[data-theme="dark"]`) in `apps/web` and mirrored in `@cuedeck/ui-tokens`.

### A. Light Theme — "Warm Paper" (Default)
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAF8F4` | Main reading/feed canvas |
| `--bg-sidebar` | `#F3F0E9` | Left rail & quiet secondary chrome |
| `--bg-surface` | `#FFFFFF` | Elevated cards, modals, reader sheet |
| `--bg-surface-hover` | `#F5F2EB` | Subtle interactive surface hover |
| `--bg-elevated` | `#FFFFFF` | Popovers, floating toolbars, command palette |
| `--bg-muted` | `#ECE8DF` | Segmented control tracks, pills, skeleton base |
| `--border-hairline` | `rgba(28, 25, 23, 0.08)` | Primary crisp dividers & card outlines |
| `--border-strong` | `rgba(28, 25, 23, 0.16)` | Active focus rings, input focus |
| `--ink-primary` | `#1C1917` | Headlines, titles, primary text (`15.6:1` on canvas) |
| `--ink-secondary` | `#57534E` | Excerpts, metadata, nav labels (`6.9:1` on canvas) |
| `--ink-tertiary` | `#78716C` | Subtle timestamps, hints, placeholders (`4.6:1`) |
| `--accent` | `#C2410C` | Signature Studio Terracotta (active cue, focus) |
| `--accent-soft` | `rgba(194, 65, 12, 0.10)` | Active nav pill wash, soft emphasis |

### B. Dark Theme — "Obsidian Ink"
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#101113` | Calm deep charcoal-obsidian canvas |
| `--bg-sidebar` | `#0C0D0F` | Recessed rail creating clear spatial hierarchy |
| `--bg-surface` | `#16171B` | Cards, drawers, reader surface |
| `--bg-surface-hover` | `#1D1F24` | Tactile hover state |
| `--bg-elevated` | `#1E2026` | Floating toolbar, Cmd+K palette, popovers |
| `--bg-muted` | `#23252C` | Segmented tracks, subtle pills |
| `--border-hairline` | `rgba(255, 255, 255, 0.075)` | Crisp subtle hairline dividers |
| `--border-strong` | `rgba(255, 255, 255, 0.16)` | Focused controls & active card outline |
| `--ink-primary` | `#F3F1EC` | Warm ivory ink (`15.4:1` on canvas) |
| `--ink-secondary` | `#A7A49E` | Comfortable secondary prose (`7.1:1`) |
| `--ink-tertiary` | `#73706B` | Muted metadata & keyboard hints |
| `--accent` | `#EA7A45` | Softened terracotta ember (high contrast on dark) |
| `--accent-soft` | `rgba(234, 122, 69, 0.14)` | Active state wash |

### C. Sepia Reading Surface (Reader Mode Option)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-sepia` | `#F4ECD8` | Classic paper reading mode |
| `--ink-sepia` | `#2C2218` | Rich espresso ink for long-form essays |

### D. Platform Brand Accents (Subtle, Desaturated)
Used solely inside platform badges, icon tints, and deterministic fallback covers — never full screaming backgrounds:
- **YouTube / Shorts:** `#D9382E` (Light) / `#F26457` (Dark)
- **LinkedIn:** `#1D67A8` (Light) / `#5CA1E3` (Dark)
- **X (Twitter):** `#1C1917` (Light) / `#E7E5E4` (Dark)
- **Engineering Blog:** `#2D7A5E` (Light) / `#58B894` (Dark)

### E. Universal Highlight Swatches (Text + Video Timestamp)
| Color | Light Wash | Light Bar/Dot | Dark Wash | Dark Bar/Dot |
| :--- | :--- | :--- | :--- | :--- |
| **Amber** | `rgba(245, 158, 11, 0.22)` | `#D97706` | `rgba(251, 191, 36, 0.22)` | `#FBBF24` |
| **Emerald** | `rgba(16, 185, 129, 0.20)` | `#059669` | `rgba(52, 211, 153, 0.20)` | `#34D399` |
| **Sky** | `rgba(14, 165, 233, 0.20)` | `#0284C7` | `rgba(56, 189, 248, 0.20)` | `#38BDF8` |
| **Rose** | `rgba(244, 63, 94, 0.18)` | `#E11D48` | `rgba(251, 113, 133, 0.20)` | `#FB7185` |
| **Violet** | `rgba(139, 92, 246, 0.18)` | `#7C3AED` | `rgba(167, 139, 250, 0.22)` | `#A78BFA` |

### F. Sync & Pipeline Status
- **Live Sync Connected:** `#16A34A` (Light) / `#4ADE80` (Dark)
- **Syncing / Pending Ingest:** `#D97706` / `#FBBF24`
- **Demo / Offline Mode:** `#78716C` / `#A8A29E` (calm neutral stone pill — never scary red)
- **Failed / Attention:** `#DC2626` / `#F87171`

---

## 3. Typography System

Loaded via `next/font/google` in `apps/web` with crisp variable font fallback stacks:

| Family | Font | Purpose | Tracking & Metrics |
| :--- | :--- | :--- | :--- |
| **Display / Editorial** | `Newsreader` (optical size, weights 400–600 + italic) | Reader Mode article titles, long-form serif body option, Vault headers, Typographic fallback covers | `-0.02em` on headings, generous `1.7` line-height in prose |
| **UI Sans** | `Inter` (weights 400–700) | Sidebar, cards, buttons, controls, compact lists, sans reader option | `-0.015em` on UI headings, clean `1.45` card excerpts |
| **Technical Mono** | `JetBrains Mono` (weights 400–600) | Video durations (`14:32`), transcript timestamps, reading times, keyboard hints (`⌘K`, `J`/`K`), code blocks | `font-variant-numeric: tabular-nums` always enabled |

### Type Scale
- **View Title:** `28px / 1.15`, `Newsreader` 500, `-0.025em`
- **Reader Article H1:** `36px–42px / 1.12`, `Newsreader` 500, `-0.03em`
- **Card Title:** `15.5px / 1.32`, `Inter` 600, `-0.015em` (clamped 2 lines)
- **Reader Body Prose:** `17px / 1.72` default (adjustable: `15px / 17px / 19px / 21px`), measure `60ch–72ch`
- **Metadata / Pills:** `11.5px / 1.0`, `JetBrains Mono` or `Inter` 500, tabular numerals

---

## 4. Layout Architecture, Radii & Spacing

### Spacing Scale
4px base grid (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64`). Generous breathing room around editorial surfaces.

### Radii
- **Buttons, Inputs, Badges:** `8px`
- **Segmented Pill Tracks:** `10px` (inner active pill `7px`)
- **Rich Preview Cards:** `14px`
- **Modals, Drawers, Cmd+K Palette:** `16px`
- **Avatars, Status Dots, Color Swatches:** `9999px`

### Elevation & Hairlines
- **Light Mode Card:** `1px solid var(--border-hairline)` + `0 1px 2px rgba(28, 25, 23, 0.04)`; on hover: `0 8px 24px -8px rgba(28, 25, 23, 0.10), 0 2px 6px -2px rgba(28, 25, 23, 0.05)`
- **Dark Mode Card:** `1px solid var(--border-hairline)` + subtle top inner highlight `inset 0 1px 0 rgba(255,255,255,0.035)`; hover strengthens border to `var(--border-strong)`
- **Floating Toolbar & Cmd+K:** `backdrop-filter: blur(16px)` with translucent elevated surface + `0 16px 40px -8px rgba(0, 0, 0, 0.22)`

### Responsive Breakpoints
- **Desktop (`>= 1280px`):** Collapsible `248px` sidebar (`64px` collapsed rail), fluid 3-column editorial grid (4-col on ultrawide `>= 1680px`), Studio Player with `380px` synced transcript sidebar.
- **Tablet / Compact Desktop (`768px – 1279px`):** Collapsible icon rail or slide-over nav, 2-column editorial grid, stacked transcript toggle drawer.
- **Mobile (`< 768px`, verified at `390×844`):** Single-column editorial feed, sticky compact top bar with search + capture + menu drawer trigger, bottom quick-action sheet, horizontal scroll-snap time-budget & platform pills, touch-friendly `44px` tap targets.

---

## 5. Motion & Interaction Craft (Emil Kowalski Discipline)

1. **Frequency-Gated Motion:**
   - **Zero animation** on high-frequency keyboard actions (`J`/`K` card focus movement, `Cmd+K` palette open/close, instant transcript jump).
   - **Snappy 120–160ms `ease-out`** on hover pills, tooltips, button `:active` press (`scale(0.97)`).
   - **Custom Curves Only:**
     - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
     - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`
     - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`
2. **Never Animate From `scale(0)`.** Popovers, floating highlight toolbar, and modals always start from `scale(0.95) + opacity: 0`.
3. **Origin-Aware Popovers.** Snooze popover, color menus, and typography controls scale from their trigger anchor; centered modals keep `transform-origin: center`.
4. **GPU-Only Properties.** Animate `transform` and `opacity` only — never `width`, `height`, `padding`, or `margin`. Never use `transition: all`.
5. **Respect `prefers-reduced-motion` & Touch Hover.** Wrap hover lifts inside `@media (hover: hover) and (pointer: fine)` and collapse spatial transitions to gentle opacity fades under `prefers-reduced-motion: reduce`.
6. **Tactile Segmented Tabs.** Time-budget smart queue pills use a sliding shared-layout indicator (`transform` + crisp spring `{ duration: 0.28, bounce: 0.1 }`).

---

## 6. Component & Platform Guidelines

### A. Platform-Aware Preview Cards (Web / Desktop / Mobile)
- **YouTube (`16:9`):** HD cover slot + bottom-left monospace duration pill (`42:18`) + chapter count badge + thin accent resume progress bar hugging the bottom edge (`Resume 14:32`).
- **YouTube Short (`9:16` / portrait framed in `16:10` stage):** Blurred ambient backdrop behind crisp centered vertical preview + `SHORT` micro-badge + duration pill.
- **Engineering Blog (`16:10`):** Cover image or crisp Newsreader typographic fallback cover + domain badge + reading time pill (`8 min read`) + 3-line excerpt.
- **LinkedIn Post / Carousel (`16:10`):** Clean post preview, author name & role, `1/5` carousel slide indicator badge, archived cover preview.
- **X (Twitter) Thread (`16:10`):** Deterministic editorial typographic quote cover when text-only (showing `@handle`, subtle X mark, opening hook in Newsreader) + `Thread · 9 posts` pill.
- **Hover Quick-Actions (Desktop fine pointer):** Smooth floating action cluster in top-right (`Queue`, `Archive`, `Snooze`, `Open`) — never obscuring the headline or duration badge.

### B. Distraction-Free Reader Mode
- Top hairline reading progress indicator synced with scroll depth.
- Clean floating utility header: Back, Item Metadata, Typography Popover (`Serif / Sans`, `S / M / L / XL`, `Narrow / Balanced / Wide`, `Paper / Sepia / Ink`), Highlights Drawer toggle, Mark Done / Archive.
- LinkedIn swipeable multi-slide carousel viewer with keyboard Left/Right arrows + dot strip.
- X unrolled thread timeline with vertical hairline thread connector, preserved inline images, and tweet counter.
- **Inline Text Selection Toolbar:** Appears smoothly above any selected text (`opacity + scale(0.96)`), offering 5 color dots + "Add note" input + immediate persistence.

### C. Distraction-Free YouTube Studio Player
- Clean 16:9 player stage with zero recommended videos (`youtube-nocookie.com/embed/...` with `rel=0&modestbranding=1`) PLUS an interactive built-in studio playback simulator fallback so timestamps, chapters, transcript auto-scroll, and "Highlight Moment" work seamlessly even offline or when embeds are restricted.
- Interactive Chapter Pills strip below player (highlights active chapter, click seeks immediately).
- **1-Click "Highlight Moment" Bar:** Captures `[currentTime - 15s, currentTime + 15s]` (adjustable range), automatically extracts matching transcript text, allows color selection + note, and pins the moment directly on the progress timeline.
- **Synced Transcript Sidebar:** Live search input inside transcript, auto-highlights active spoken line, click any timestamp to jump immediately.

### D. Unified Highlights Vault & Export
- Editorial cards grouped by source or flat stream, filterable by **Kind** (`All / Text / Video Moments`), **Color**, **Platform**, and **Tag**.
- Live **Export Modal** supporting **Markdown**, **Obsidian** (with YAML frontmatter + callout blocks + timestamp deep-links), and **Notion-friendly** formatting, with live preview, 1-click Copy, and `.md` download.

### E. `Cmd+K` Instant Search Palette
- Zero open/close animation for instant keyboard responsiveness.
- Searches across **titles**, **authors**, **Reader Markdown**, **highlights & notes**, and **YouTube spoken transcripts**.
- Video transcript hits display a highlighted matched snippet + monospace timestamp badge (`14:32`); pressing Enter opens the video Studio Player seeked directly to that second.

### F. Cross-Platform Parity Notes
- **Tauri v2 Desktop (`apps/desktop`):** Wraps `apps/web` static export cleanly (`NEXT_PUBLIC_STATIC_EXPORT` friendly). Reserves clean macOS/Windows header breathing room and `Cmd/Ctrl+Shift+S` global quick capture hook.
- **Expo Mobile (`apps/mobile`):** Shares exact Warm Paper / Obsidian Ink hex values, platform accents, highlight swatches, and Time-Budget pill labels (`Quick <3m`, `Break 5–10m`, `Deep Dive 20m+`) with bottom tab navigation (`Inbox`, `Queue`, `Vault`, `Search`).
- **WXT Browser Extension (`apps/extension`):** Compact `340px` popover styled in the exact same surface/hairline/terracotta tokens showing instant detected platform badge, cover thumbnail preview, collection/tag picker, and `<150ms` save confirmation.

---

## 7. Keyboard Shortcut Map

| Key | Action |
| :--- | :--- |
| `Cmd/Ctrl + K` | Open Instant Search & Transcript Jump |
| `N` | Open Quick Capture modal |
| `J` / `K` | Move card selection down / up |
| `Enter` | Open selected item in Reader or YouTube Studio |
| `Q` | Toggle selected item in Queue |
| `E` | Archive selected item |
| `S` | Open Snooze picker for selected item |
| `H` | Jump to Highlights Vault (or Highlight Moment in player) |
| `Space` | Play / Pause (in Studio Player) |
| `←` / `→` | Seek ±10s (Player) or Previous/Next Slide (LinkedIn Carousel) |
| `T` | Toggle Light (Warm Paper) / Dark (Obsidian Ink) theme |
| `?` | Toggle Keyboard Shortcuts cheat sheet |
| `Esc` | Close active modal / popover / reader |

---

## 8. Accessibility Baseline
- Minimum WCAG AA contrast (`>= 4.5:1`) for all body and metadata text in both Warm Paper and Obsidian Ink themes.
- Full keyboard navigation with visible `2px` terracotta-tinted focus rings (`:focus-visible`).
- Proper `aria-label`, `role="dialog"`, `role="tablist"`, `aria-pressed`, and screen-reader labels on every icon-only control.
- Minimum `44×44px` effective touch targets on mobile viewports.
- Honor `prefers-reduced-motion: reduce` globally.
