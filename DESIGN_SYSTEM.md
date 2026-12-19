# On The Line (OTL) — Design System & Figma Integration Rules

This document defines the design system structure, tokens, components, styling conventions, and project layout for **On The Line (OTL)** so Figma designs can be translated into production code consistently via MCP.

---

## 1. Token Definitions

- **Location:** [`public/styles.css`](public/styles.css) (lines 1–39), defined as CSS custom properties on `:root`.
- **Format:** Flat semantic CSS variables grouped by surface, ink, accent, border, elevation, radius, and typography.
- **Transformation system:** None (zero-build runtime CSS variables; no Style Dictionary or PostCSS pipeline).

```css
:root {
  /* Surfaces */
  --bg-paper: #f6f2ea;
  --bg-surface: #fdfbf7;
  --bg-inset: #efe9de;
  --bg-console: #1b1715;
  --bg-console-elev: #26201d;

  /* Ink / Text */
  --ink-primary: #1d1815;
  --ink-secondary: #5a5049;
  --ink-muted: #847870;
  --ink-on-dark: #f4eee6;
  --ink-on-dark-muted: #a69a90;

  /* Semantic Accents */
  --accent-terracotta: #b8512e;
  --accent-terracotta-hover: #9f4324;
  --accent-terracotta-soft: #f5e5dd;
  --accent-sage: #387155;
  --accent-sage-soft: #e2efe8;
  --accent-amber: #a86c1e;
  --accent-amber-soft: #f7ecd9;
  --accent-rose: #9e3535;
  --accent-rose-soft: #f8e4e4;

  /* Borders & Elevation */
  --border-subtle: #e4dccf;
  --border-strong: #cfc4b4;
  --border-dark: #38302b;
  --shadow-sm: 0 1px 2px rgba(29, 24, 21, 0.05);
  --shadow-md: 0 8px 24px rgba(29, 24, 21, 0.07);
  --shadow-lg: 0 18px 44px rgba(29, 24, 21, 0.12);

  /* Radii */
  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 20px;

  /* Typography */
  --font-display: 'Instrument Serif', Georgia, serif;
  --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}
```

**Figma-to-code rule:** Map Figma color/type/radius styles to existing `--*` variables first. Add new tokens to `:root` in `public/styles.css` rather than hardcoding hex values inside component rules.

---

## 2. Component Library

- **Location:** Static HTML shells in [`public/index.html`](public/index.html), dynamic HTML templates in [`public/app.js`](public/app.js), and styles in [`public/styles.css`](public/styles.css).
- **Architecture:** Vanilla DOM rendering with template-literal render functions (`renderPersonas`, `renderDtmfPad`, `renderSchedules`, `renderCallers`) and delegated event listeners. No virtual DOM or Web Components.
- **Documentation / Storybook:** None.

Key reusable CSS component patterns:
- **Buttons:** `.btn` + modifiers (`.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-dark`)
- **Cards & Panels:** `.hero-card`, `.persona-card`, `.panel`, `.metric-tile`, `.telemetry-box`
- **Pills & Chips:** `.phone-chip`, `.choice-pill` (`.active`), `.idea-chip`, `.mode-tab` (`.active`)
- **Dark Live Console:** `.console-shell`, `.console-bar`, `.console-body`, `.transcript-feed`, `.dtmf-pad`
- **Modals & Multi-Step Wizard:** `.modal-backdrop`, `.modal-card`, `.modal-card-wide`, `.builder-step`, `.step-label`

```html
<!-- Example Button + Pill Pattern -->
<button class="btn btn-primary" type="button">Ring My Phone Now</button>
<div class="pill-group">
  <button class="choice-pill active" type="button">Female</button>
  <button class="choice-pill" type="button">Male</button>
</div>
```

---

## 3. Frameworks & Libraries

- **UI Framework:** None (Vanilla HTML5 + ES Modules in browser).
- **Styling Library:** Plain CSS3 in [`public/styles.css`](public/styles.css) (no Tailwind, Sass, or CSS-in-JS in the production app).
- **Build System / Bundler:** None. Express serves [`public/`](public/) directly via `express.static(PUBLIC_DIR)` in [`src/server.js`](src/server.js).
- **Runtime & Backend:** Node.js `>=20` (ESM `"type": "module"`), `express`, `ws`, `twilio`, `dotenv` (see [`package.json`](package.json)).

**Figma-to-code rule:** Do not output JSX, React hooks, or Tailwind utility classes when modifying `public/`. Translate Figma frames into semantic HTML + CSS classes using `:root` tokens.

---

## 4. Asset Management

- **Storage:** Static assets live under [`public/`](public/) and are served from `/` (e.g., `/styles.css`, `/app.js`). Create `public/assets/` if adding images, audio, or SVG illustrations.
- **Optimization:** No bundler/image pipeline; optimize images (WebP/SVG, compressed PNG) before placing them in `public/assets/`.
- **Fonts / External CDNs:** Google Fonts (`Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono`) loaded via `<link>` tags in [`public/index.html`](public/index.html) (lines 11–16).

---

## 5. Icon System

- **Storage & Usage:** Minimalist editorial aesthetic currently relies on typographic badges (`.brand-mark`, `.step-label`), CSS status indicators (`.status-dot`, `.live-indicator`), and plain text labels rather than a heavy icon pack.
- **Figma-to-code rule:** When importing icons from Figma, use clean inline `<svg>` elements (`width`/`height` `16px–20px`, `stroke="currentColor"`, `fill="none"`, `aria-hidden="true"`) or place reusable SVGs in `public/assets/icons/` using kebab-case filenames (e.g., `phone-ring.svg`, `mic-on.svg`).

---

## 6. Styling Approach

- **Methodology:** Semantic, component-scoped class names in a single stylesheet ([`public/styles.css`](public/styles.css)) organized top-to-bottom by page section (Header → Hero → Personas → Console → Call Studio → Memory → Modal → Footer → Media Queries).
- **Global Styles:** Box-sizing reset, smooth scrolling, dotted paper background (`radial-gradient`), and base body typography (`15px`, `1.6` line-height).
- **Layout System:** Centered `.page-shell` (`max-width: 1180px`, `padding: 0 24px 88px`) using CSS Grid for multi-column regions (`.hero`, `.personas-grid`, `.console-body`, `.studio-grid`, `.form-row-2`) and Flexbox for toolbars/pills.
- **Responsive Breakpoints:** Desktop-first with two breakpoints at the bottom of `public/styles.css`:
  - `@media (max-width: 900px)` — collapses multi-column grids to `1fr`, hides `.header-nav`, stacks console transcript/sidebar.
  - `@media (max-width: 600px)` — collapses `.form-row-2` to `1fr`, tightens hero padding.

```css
@media (max-width: 900px) {
  .hero,
  .personas-grid,
  .console-body,
  .studio-grid {
    grid-template-columns: 1fr;
  }
  .header-nav {
    display: none;
  }
}
```

---

## 7. Project Structure

```text
on-the-line/
├── package.json              # Node 20+ ESM config & scripts (start, dev, test)
├── render.yaml               # Render cloud deployment blueprint
├── DESIGN_SYSTEM.md          # This Figma MCP design system rules doc
├── README.md                 # Setup & architecture guide
├── DEMO_SCRIPT.md            # Hackathon video storyboard
├── src/
│   ├── server.js             # Express routes, Twilio Voice/SMS webhooks, WS + SSE
│   ├── relayHandler.js       # Twilio ConversationRelay WS engine & barge-in
│   ├── personas.js           # 18 ElevenLabs voices, 4 base personas, customization
│   ├── llm.js                # Streaming OpenAI/Gemini/Anthropic + family summaries
│   ├── scheduler.js          # Outbound calls, delays, Nana Daily Ring, caregiver SMS
│   ├── memory.js             # Cross-call Caller-ID memory extraction & injection
│   ├── safety.js             # Crisis helpline safety guardrail
│   └── store.js              # Atomic JSON persistence (data/otl-store.json)
├── public/
│   ├── index.html            # Main web portal & 3-step persona customizer modal
│   ├── styles.css            # Design tokens + all component/responsive styles
│   └── app.js                # Client state, SSE listener, WS simulator, modal logic
└── test/
    └── smoke.test.js         # Automated Node test suite
```

### Feature Integration Checklist (for Figma Designs)
1. Preserve all interactive element `id` and `data-*` hooks referenced by [`public/app.js`](public/app.js) (`#personas-grid`, `#dtmf-pad`, `#transcript-feed`, `#outbound-form`, `#custom-modal`, etc.).
2. Keep high contrast on both light paper surfaces (`--bg-paper` / `--bg-surface`) and dark console surfaces (`--bg-console`).
3. Ensure grandma-friendly touch targets (`min-height: 44px` on mobile) and clear visual hierarchy for the no-login **"Call My Phone"** judge flow, **Stealth SMS Code Word**, and **Nana's Family Summary** feed.
