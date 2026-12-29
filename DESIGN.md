# Telegram Toolset design

**Blue toolbox** is the approved identity (concept 02). A rounded blue case, an orange handle,
two catches and a white plane pointing up and right make the mark recognizable at a glance.
Keep this silhouette when refining the artwork. The toolbox identifies the app. The plane
and a dotted flight path connect it to Telegram.

![Full and small marks, one-color silhouette, and the tool icons in light and dark themes](./assets/brand/reference.png)

## Choose an asset

| Where | Source | Use |
| --- | --- | --- |
| Header and scalable artwork | [logo.svg](./public/logo.svg) | Color mark, 40 px in the app. Leave clear space and keep the square aspect ratio. |
| Browser tab | [favicon.svg](./public/favicon.svg) | Simplified geometry for 16–32 px. Keep the PNG fallback and Apple touch icon. |
| Single ink | [toolbox-mono.svg](./assets/brand/toolbox-mono.svg) | Inline or mask with `currentColor`. The plane and handle opening are transparent. |
| Social image and PNGs | [logo-source.png](./assets/brand/logo-source.png) | Original dimensional artwork. The SVGs are separately drawn, editable vectors. |
| Home and social illustration | [flight.svg](./src/views/flight.svg) | Anchor at the lower end of the sky panel. Keep the text clear in both writing directions. |
| Tool identity | [assets/icons](./assets/icons) | One outline per tool, shared by the catalog and the tool page. |
| Common actions | [Lucide Vue](https://lucide.dev/guide/packages/lucide-vue) | Named imports for controls such as search, star, sort, back and close. |

Use highlights and depth on the toolbox and flight illustration. Keep the working area calm
with solid surfaces, thin borders, system type and one clear primary action. Give the logo
an empty `alt` inside the named home link. The flight illustration is decorative.

## Build from existing components

- [App.vue](./src/App.vue) provides the shell, system theme, visible focus and reduced motion.
  [theme.css](./src/theme.css) defines the shared Tailwind colors. Use its semantic roles below.
- [LandingView.vue](./src/views/LandingView.vue) shows the catalog, search and favorites. Keep both
  the two-column mobile grid and the list useful. Let the tool name and purpose wrap.
- [ToolHeader.vue](./src/components/layout/ToolHeader.vue) provides the tool title, icon and way back.
  Pass the stable tool ID. Local data uses the database icon because it is available without sign-in.
- [LoginModal.vue](./src/components/auth/LoginModal.vue) shows the dialog pattern, including focus
  management, explicit labels, masked fields and clear recovery actions. Use
  [ChatSelector.vue](./src/components/telegram/ChatSelector.vue) for chat selection.
- Name the job in ordinary language. Describe the result in one sentence. For a destructive
  action, show the exact target and count before confirmation. Color supplements the wording.

| UI role | Light | Dark |
| --- | --- | --- |
| Page / raised surface | `gray-50` / white | `gray-950` / `gray-900` |
| Title / supporting copy | `gray-900` / `gray-600` | white / `gray-400` |
| Subtle divider | `gray-200` | `gray-800` |
| Primary action | `blue-600` with white text, hover `blue-700` | Same |
| Link | `blue-700` | `blue-300` |

Use the orange handle as a warm accent. Reserve amber warnings, red destructive actions, and
green success states for actual outcomes. A tool's tile color identifies the tool.

- **Scale.** Use system UI fonts, 24 px bold tool headings, 16 px semibold card names
  (14 px on small screens), 14 px body and 12 px captions. Keep the larger headline on home.
- **Rhythm.** Use 4 px spacing increments, 16 px page gutters, 12–16 px card gaps and
  16–24 px panel padding. Use 4 px input, 6 px button, 8 px card and 12 px dialog corners.
  Keep shadows subtle (`shadow-sm` for cards, `shadow-lg` for menus and dialogs).
- **Interaction.** Keep controls visible and keyboard reachable. Aim for at least 40 px touch
  targets and 4.5:1 normal text contrast. Use brief color transitions around 100 ms.
  Preserve native cursors, reduced motion and explicit focus indicators.
- **Localization.** Use logical spacing and `text-start`. Mirror back arrows and the scene in RTL.
  Preserve the logo, tool glyphs and LTR technical tokens. Prefer unambiguous, localized dates.
  Check long translations, empty results and recovery messages.

## Add a tool icon

1. Pick a stable kebab-case ID in [the registry](./src/modules/index.ts). Favorites use that ID.
   Name the file `assets/icons/<id>.svg`. Start with [the archive icon](./assets/icons/backups.svg).
2. Draw on a 24 × 24 grid with roughly 2 units of breathing room, a 2-unit `currentColor` stroke,
   round caps and joins, and no fill. Use basic SVG shapes and paths. Keep the silhouette distinct
   at actual size. Avoid text, embedded images, scripts, external links and hardcoded colors.
3. Set `iconClass` in the registry using complete light and dark Tailwind class names.
   [ToolIcon.vue](./src/components/common/ToolIcon.vue) resolves the file by ID as a CSS mask.
   The catalog uses 24 px in a 44 px tile. Tool headers use 26 px in a 48 px tile.
   Give the surrounding control a translated name. The glyph itself is hidden from screen readers.
4. Refresh the reference sheet and run the checks below. A missing or extra glyph fails the
   registry test. Browser tests also decode the actual masks.

## Review and regenerate

With the project's pinned Node version, run `npm ci` and `npx playwright install chromium` first.

| Change | Command | Review |
| --- | --- | --- |
| SVGs, icon palette or registry | `npm run brand:sheet` | [Reference sheet](./assets/brand/reference.png) in both themes, favicon at 16, 24 and 32 px |
| Flight illustration or social copy | `npm run social:generate` | [Social preview](./public/social-preview.png) at 2560 × 1280 |
| Raster master | `npm run brand:generate` | All PNGs, including the sheet. Check SVGs against the new master separately. |

Commit edited sources and regenerated outputs together. Keep screenshots free of real accounts.
For quick feedback run `npm run test:unit -- tests/unit/brand-assets.spec.ts` and
`npm run test:e2e -- tests/e2e/responsive.spec.ts`. Before handoff run the
[full checks](./CONTRIBUTING.md). Inspect desktop and 320–390 px mobile widths, both themes,
English and an RTL locale. Try keyboard search, a favorite, opening a tool and returning.
Use mock data for account screens.
