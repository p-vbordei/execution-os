# Project: PMTool UI/UX Interaction & Visual Polish Pass

## Architecture
PMTool is a high-performance project management web application built on Cloudflare Workers and static edge assets:
- **Design System**: Obsidian & Amber (`DESIGN.md`), featuring deep dark obsidian surfaces, warm amber brand accents, precise typographic scale, glass backdrops, and standardized elevations.
- **Frontend Architecture**:
  - Global Shell Chrome: Header, sidebar navigation, breadcrumbs, command palette, theme switcher popover, notification toasts, modal/drawer containers.
  - 9 Primary Views:
    1. Kanban Boards (`#view-boards`): Multi-column task boards, cards, drag-and-drop, filter bars.
    2. Whiteboard / Canvas (`#view-whiteboard`): Freeform canvas, sticky notes, connectors, dock tool controls.
    3. Calendar (`#view-calendar`): Month/week grid, agenda event cards, time blocks, event modals.
    4. Meetings (`#view-meetings`): Meeting agendas, timer, EOS Level 10 structure, action item generation.
    5. Org Chart (`#view-org`): Tree hierarchy, node cards, reporting lines, member profile drawers.
    6. Rocks (`#view-rocks`): Quarterly EOS priorities, milestone progress bars, status indicators.
    7. Scorecard (`#view-scorecard`): Weekly KPI metrics table, owner avatars, measurable goal targets.
    8. Vision / VTO (`#view-vision`): Multi-section EOS Vision/Traction Organizer documents.
    9. Feedback (`#view-feedback`): People Analyzer quadrant matrix, core value ratings, GWC evaluations.
- **Feedback & Interaction Contract**:
  - Every view and data component must support 4 explicit states: Loading (spinners/skeletons), Empty (helpful guidance + CTA), Error (contextual alert + retry button), and Active (polished data display).
  - Keyboard accessibility: Standard focus rings matching `--border-focus` (`#f59e0b`), Esc dismissal for all dialogs/drawers, ARIA landmarks and labels.
  - Responsive behavior: Fluid layouts, compact/icon sidebar collapse, Zen mode header transitions without layout reflow.

## Code Layout
- `app/public/css/style.css`: Core design system tokens, themes, global chrome, feedback components, modal/drawer styling.
- `app/public/css/calendar.css`: Calendar grid and event scheduling styles.
- `app/public/js/theme.js`: Multi-theme management engine and runtime tokens.
- `app/public/js/app.js`: Client-side router, view lifecycle controllers, DOM event handlers, modal controllers.
- `app/public/index.html`: Base shell markup, zero-flash theme bootstrap, modal roots, popover containers.
- `app/tests/`: Vitest automated test suites (894 unit & integration tests).

## Feature Inventory
| # | Feature / Deliverable | Description | Milestone | Source |
|---|----------------------|-------------|-----------|--------|
| U01 | CSS Variable Registry | Complete missing token declarations in `:root` (elevations, radii, functional accents, glass, note colors, grid spacing, typography) | M1 | Survey (Explorer UI 1) |
| U02 | Obsidian & Amber Theme Matrix | 74-token matrix in `html[data-theme="obsidian"]` in `style.css` and registration in `theme.js` & `index.html` | M1 | Survey (Explorer UI 1) |
| U03 | Focus Ring Harmonization | `:focus-visible` styling using `--border-focus` (`#f59e0b`) across interactive controls | M1 | Survey (Explorer UI 1 & 3) |
| U04 | Global Chrome Polish | Sidebar icon/hidden mode divider selector, `.header-ctrl-btn` styling, GPU-accelerated Zen mode header transitions | M1 | Survey (Explorer UI 1) |
| U05 | Toast Notification Polish | Added warning toast styling, tokenized success/info/error borders and shadows | M1 | Survey (Explorer UI 1) |
| U06 | Shared Feedback System | Reusable loading skeleton/spinner, empty state with CTA, and error alert banners with retry mechanisms | M2 | Survey (Explorer UI 2) |
| U07 | Accessibility & Modal Focus Trap | Focus trap, Esc key listener for all open modals/drawers/popovers, ARIA attributes, tab sequence | M2 | Survey (Explorer UI 3) |
| U08 | Kanban Boards Polish | Column headers, task cards, drag indicators, filter controls, empty column states, card detail modals | M3 | Survey (Explorer UI 2) |
| U09 | Whiteboard / Canvas Polish | Canvas grid, sticky note color palette tokens, tool dock buttons, zoom controls, empty canvas state | M3 | Survey (Explorer UI 2) |
| U10 | Calendar View Polish | Month/week grid lines, current day highlight, event badge badges, event creation modal, empty agenda | M3 | Survey (Explorer UI 2) |
| U11 | Meetings View Polish | L10 meeting flow, agenda item timer bar, attendee avatars, action item checkmarks, meeting error/empty states | M4 | Survey (Explorer UI 2) |
| U12 | Org Chart View Polish | Node cards, relationship connectors, role badges, member detail slide-out drawer, empty department state | M4 | Survey (Explorer UI 2) |
| U13 | Rocks View Polish | Quarterly priority list, progress bars, milestone checklists, owner badges, empty rocks state | M4 | Survey (Explorer UI 2) |
| U14 | Scorecard View Polish | Weekly metric table, on-track/off-track status badges, numerical inputs, empty scorecard state | M4 | Survey (Explorer UI 2) |
| U15 | Vision / VTO View Polish | Section accordion/cards, core focus targets, 10-year target, 3-year picture, empty state | M4 | Survey (Explorer UI 2) |
| U16 | Feedback View Polish | People Analyzer 4-quadrant scatter chart, + / - / +- ratings, GWC toggles, bar standard indicator | M4 | Survey (Explorer UI 2) |
| U17 | Interaction & State Regression Suite | Comprehensive UI component tests asserting state rendering, keyboard navigation, and theme compatibility | M5 | Survey (Explorer UI 3) |
| U18 | Full Test Pass & Victory Audit | 100% test pass on Vitest suite (894+ tests), clean TypeScript typecheck (`tsc --noEmit`), clean production build dry-run | M5 | User AC |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Tokens, CSS Architecture & Global Chrome Polish | U01-U05: `:root` tokens, Obsidian theme, focus rings, header/sidebar/toast polish | none | DONE |
| M2 | Shared Feedback System & Accessibility Architecture | U06-U07: Shared loading/empty/error UI components, modal focus trapping & Esc handling, ARIA | M1 | PLANNED |
| M3 | Core Execution Views Polish | U08-U10: Kanban Boards, Whiteboard/Canvas, Calendar | M2 | PLANNED |
| M4 | Leadership & Planning Views Polish | U11-U16: Meetings, Org Chart, Rocks, Scorecard, Vision/VTO, Feedback | M2 | PLANNED |
| M5 | Automated Verification, Regression Suite & Victory Audit | U17-U18: Comprehensive UI tests, zero regressions, typecheck, dry-run build, victory audit | M1, M2, M3, M4 | PLANNED |

## Interface Contracts

### Design Tokens (`DESIGN.md` ↔ `style.css` ↔ Views)
- Primary surface colors must follow `--t-bg` (`#0c0d0e`), `--t-surface` (`#15181b`), and `--t-surface-2` (`#1d2125`).
- Brand accent is `--t-brand: #f59e0b` (Amber) with text `--brand-ink: #08090a`.
- Focus outlines must use `outline: 2px solid var(--border-focus, #f59e0b) !important;` with `outline-offset: 2px !important;` (or 1px for compact controls).

### Shared Feedback Components (`app.js` / Shared UI ↔ 9 Views)
- `renderLoadingState(container, options)`: Injects Obsidian-themed skeleton rows or amber spinner with aria-busy="true".
- `renderEmptyState(container, { title, description, actionText, onAction, icon })`: Injects centered empty state card with guidance and amber action button.
- `renderErrorState(container, { error, onRetry, message })`: Injects alert banner with error message and retry button.

### Modal & Dialog Dismissal (`app.js` ↔ Global Window Events)
- All modals, drawers, and popovers must be dismissible via `Escape` key.
- Opening a modal must set focus to the first interactive element or close button and trap Tab cycles within the modal container.
- Closing a modal must restore focus to the triggering element.
