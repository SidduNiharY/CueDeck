# CueDeck v2 — Design System & Product Specification (`DESIGN.md`)

> **Visual Bookmark Deck, Direct Redirect & Personal Ideas Studio**  
> **Aesthetic Direction: "Quiet Studio"** — Calm, editorial, tactile warmth inspired by **Linear**, **Raindrop**, **Craft**, and **Are.na**.  
> Applies across **Next.js Web**, **Tauri v2 Desktop (macOS / Windows)**, **Expo Mobile (iOS / Android)**, and **WXT Browser Extension**.

---

## 1. Core Product Philosophy (v2)

1. **Zero Platform Mimicking.** CueDeck never rebuilds YouTube's player, LinkedIn's carousel UI, X's thread timeline, or a cloned blog reader. The original apps already do that best.
2. **Visual Previews + Direct Redirect.** Every card leads with a crisp permanent preview thumbnail. Clicking the **thumbnail** (or `Open ↗`) jumps straight to the native app/URL.
3. **Two Clear Intents:**
   - **Watch / Read Once:** Consume it in its native app, then click **Done & Delete** (hard delete + 5-second Undo toast) to keep your deck clean.
   - **Ideas to Build:** Toggle **Save as Idea** to track implementation status (`Saved`, `Planned`, `Building`, `Implemented`), priority (`Low`, `Medium`, `High`), Markdown notes, action checklists, project folder, and your own Repo/Build URL inside the lightweight **Idea Panel**.
4. **Dedicated Sections, Never a Messy Mixed Inbox.** Every link auto-sorts into its own calm section: **Videos**, **Blogs**, **LinkedIn**, **X**, **Other Links**, plus **Ideas to Build**, **Projects**, and **Tags**.
5. **Lightweight Plain-Text Backup.** A collapsed **Saved Excerpt Backup** accordion inside the Idea Panel preserves key plain text if an original post disappears — never mimicking the source platform.

---

## 2. Color System & Semantic Tokens

Exposed via CSS custom properties (`:root` / `[data-theme="dark"]`) in `apps/web` and mirrored in `@cuedeck/ui-tokens`.

### A. Light Theme — "Warm Paper"
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAF8F4` | Main deck canvas |
| `--bg-sidebar` | `#F3F0E9` | Recessed section rail |
| `--bg-surface` | `#FFFFFF` | Cards, Idea Panel, modals |
| `--bg-surface-hover` | `#F6F3EC` | Subtle hover feedback |
| `--bg-elevated` | `#FFFFFF` | Command palette & floating dialogs |
| `--bg-muted` | `#ECE8DF` | Segmented tracks, pills, shimmer base |
| `--border-hairline` | `rgba(28, 25, 23, 0.085)` | Crisp dividers & outlines |
| `--border-strong` | `rgba(28, 25, 23, 0.16)` | Active borders & focus |
| `--ink-primary` | `#1C1917` | Headlines & primary labels |
| `--ink-secondary` | `#57534E` | Secondary metadata & notes |
| `--ink-tertiary` | `#78716C` | Domains, durations, hints |
| `--accent` | `#C2410C` | Signature Studio Terracotta |

### B. Dark Theme — "Obsidian Ink"
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#101113` | Deep charcoal-obsidian canvas |
| `--bg-sidebar` | `#0B0C0E` | Recessed left navigation rail |
| `--bg-surface` | `#16171B` | Cards, Idea Panel, drawers |
| `--bg-surface-hover` | `#1C1E23` | Tactile hover surface |
| `--bg-elevated` | `#1E2026` | Modals & Cmd+K palette |
| `--bg-muted` | `#22242B` | Segmented tracks & pills |
| `--border-hairline` | `rgba(255, 255, 255, 0.075)` | Subtle crisp dividers |
| `--ink-primary` | `#F3F1EC` | Warm ivory ink |
| `--ink-secondary` | `#A8A49C` | Comfortable secondary ink |
| `--ink-tertiary` | `#7B7770` | Muted metadata |
| `--accent` | `#EA7A45` | Softened terracotta ember |

### C. Platform Brand Accents (Subtle Badges Only)
- **YouTube / Shorts:** `#D9382E` (Light) / `#F26457` (Dark)
- **Blogs / Articles:** `#2D7A5E` (Light) / `#58B894` (Dark)
- **LinkedIn:** `#1D67A8` (Light) / `#5CA1E3` (Dark)
- **X:** `#1C1917` (Light) / `#ECEAE4` (Dark)
- **Other Links:** `#6B5B95` (Light) / `#A78BFA` (Dark)

### D. Idea Status & Priority Accents
| Status | Light Ink / Wash | Dark Ink / Wash |
| :--- | :--- | :--- |
| **Saved** | `#57534E` / `rgba(87,83,78,0.10)` | `#C7C4BC` / `rgba(199,196,188,0.14)` |
| **Planned** | `#0369A1` / `rgba(14,165,233,0.13)` | `#38BDF8` / `rgba(56,189,248,0.16)` |
| **Building** | `#C2410C` / `rgba(194,65,12,0.12)` | `#FB923C` / `rgba(251,146,60,0.18)` |
| **Implemented** | `#047857` / `rgba(16,185,129,0.14)` | `#34D399` / `rgba(52,211,153,0.16)` |

| Priority | Accent |
| :--- | :--- |
| **High** | `#DC2626` (Light) / `#F87171` (Dark) |
| **Medium** | `#D97706` (Light) / `#FBBF24` (Dark) |
| **Low** | `#78716C` (Light) / `#A8A29E` (Dark) |

---

## 3. Typography & Layout

- **Display / Editorial (`Newsreader`):** View headers, Idea Panel titles, minimal fallback covers.
- **UI Sans (`Inter`):** Sidebar, cards, buttons, notes, checklists.
- **Technical Mono (`JetBrains Mono`, `tabular-nums`):** Durations, read times, counts, shortcuts, checklist progress (`2/4`).

### Navigation Architecture
1. **Sections** (auto-sorted by source type):
   - **Videos** (YouTube + Shorts) — Time-Budget pills (`All`, `Quick <3m`, `Break 5–10m`, `Deep Dive 20m+`)
   - **Blogs** (Engineering articles) — Time-Budget pills (`All`, `Quick <3m`, `Break 5–10m`, `Deep Dive 20m+`)
   - **LinkedIn**
   - **X**
   - **Other Links**
2. **Workspace**:
   - **Ideas to Build** (`isIdea === true`) — Status pills, Priority select, Source filter, **Export Ideas** (`Markdown`, `Obsidian`, `Notion`, `JSON`).
3. **Projects** (custom folders) & **Tags**.

### Responsive Breakpoints
- **Desktop (`>= 1280px`):** Collapsible `248px` sidebar (`64px` rail), 3-column card grid (4-col on `2xl`), `440px` slide-over Idea Panel.
- **Mobile (`< 768px`, verified at `390×844`):** Single-column visual deck, sticky compact header with menu/search/theme/capture, horizontal scrollable filter pills with soft fade mask, full-height Idea Panel sheet.

---

## 4. Card Anatomy (Split Action)

- **Top Thumbnail Zone (`<a href={canonicalUrl} target="_blank">`):**
  - Permanent `16:10` slot (Shorts framed gracefully at `9:16` inside dark ambient plate) with safe `imgRef.complete` shimmer removal.
  - Gentle dark-mode cover toning (`brightness(0.88) contrast(1.04)`) and inset hairline ring.
  - Text-only fallback covers render a calm, minimal editorial card (**title + domain + accent dot** — never imitating a tweet or LinkedIn post).
  - Top-left: subtle platform badge (`YouTube`, `Short`, `Blog`, `LinkedIn`, `X`, `Link`).
  - Top-right (on hover): crisp `Open ↗` pill.
  - Bottom-left (Videos & Blogs): monospace duration or read-time pill.
- **Bottom Footer Zone (opens Idea Panel):**
  - 2-line title, domain/author meta row.
  - If promoted as Idea: compact status badge + checklist ratio (e.g., `Building · 2/4`).
  - If personal note exists: quiet 1-line truncated note preview.
  - Action cluster: **Idea Panel** button, **Save as Idea** lightbulb toggle, **Done & Delete** checkmark/trash button (triggers **5-second Undo toast**).

---

## 5. Idea Panel (Right Slide-Over)

- Preview thumbnail (links externally) + **"Open in {Platform} ↗"** primary CTA + **"Done & Delete"** button.
- **Save as Idea** toggle switch.
- **Status** segmented selector (`Saved | Planned | Building | Implemented`) & **Priority** selector (`Low | Medium | High`).
- **Implementation Notes** (auto-saving Markdown textarea).
- **Action Checklist** (add step, toggle check with live progress bar, delete step).
- **Projects & Tags** assignment chips + **My Repo / Build URL** input with clickable open link button.
- **Collapsed "Saved Excerpt Backup" Accordion** (closed by default; plain-text backup only, zero source platform styling).

---

## 6. Motion & Keyboard Craft (Emil Kowalski Discipline)

- **Zero animation** on high-frequency keyboard actions (`Cmd+K`, `J`/`K` focus ring, `Esc`).
- **Snappy 140–220ms `cubic-bezier(0.23, 1, 0.32, 1)`** on buttons (`scale(0.97)` on `:active`), popovers, and Idea Panel slide-over (`cubic-bezier(0.32, 0.72, 0, 1)`).
- GPU-only (`transform`, `opacity`), gated hover lifts (`@media (hover: hover) and (pointer: fine)`), and full `prefers-reduced-motion` support.

| Key | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Instant Search (titles, domains, tags, notes, checklists, excerpts) |
| `⌘↵` (in search) | Open external original URL directly |
| `N` | Quick Capture URL (with "Save to Ideas" toggle) |
| `J` / `K` | Move card selection |
| `Enter` | Open Idea Panel for selected card |
| `O` | Open original external URL for selected card |
| `I` | Toggle "Save as Idea" for selected card |
| `D` / `Backspace` | Done & Delete selected card (5s Undo) |
| `T` | Toggle Warm Paper / Obsidian Ink |
| `?` | Keyboard shortcuts cheat sheet |
| `Esc` | Close active panel / modal |

---

## 7. Persistence, OAuth 2.0, PWA Share Target & Cross-Platform Parity

- Browser state persists to `localStorage` under **`cuedeck_v2_state`** (items, edits, Idea metadata, checklists, projects, deletes) with a 1-click **Reset Demo** action in the sidebar footer.
- **Auth (`AuthModal.tsx`, `/auth`, `/auth/callback`):** Quiet Studio **"Continue with Google"** and **"Continue with GitHub"** buttons sit above the email divider, probing `GET /api/v1/auth/oauth/providers`. When configured, clicking starts the API OAuth 2.0 flow and exchanges the one-time `oauth_code` at `/auth/callback`. When local/unconfigured, both fall back seamlessly to Demo Studio with a subtle configuration hint (`GOOGLE_CLIENT_ID` / `GITHUB_CLIENT_ID`).
- **PWA 1-Tap Web Share Target (`public/manifest.webmanifest`, `public/sw.js`, `/share`):** Installable standalone PWA manifest with `share_target` pointing to `GET /share` (`title`, `text`, `url`) plus `192×192` and `512×512` PNG icons. Sharing from YouTube, LinkedIn, X, or a mobile browser extracts the first `http(s)` URL, auto-saves immediately into the matching section (`Videos` / `Blogs` / `LinkedIn` / `X` / `Other`), and presents a calm confirmation card with 1-tap **Promote to Idea to Build**, **Undo**, and **Open in CueDeck**.
- Auto-probes NestJS API (`NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`) and WebSocket (`ws://localhost:4000/ws`) cleanly without blocking offline Demo Studio.
- Static export (`STATIC_EXPORT=true next build` → `apps/web/out/`) powers **Tauri v2 Desktop** seamlessly.
