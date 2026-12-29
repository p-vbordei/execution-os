---
target: PMTool main app (Web, Operate mode)
total_score: 23
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
timestamp: 2026-08-25T20-55-54Z
slug: public-index-html
---
# PMTool — Impeccable Critique (Operate mode)

Target: public/index.html (main SPA shell + app.js/canvas.js/style.css)

## Design Health Score (Nielsen, 0–4)

| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | Solid toasts/sync dot; no loaders on fetch |
| 2 | Match System / Real World | 2 | Dev jargon statuses/seed data; mixed EN/RO |
| 3 | User Control and Freedom | 3 | Escape closes ~20 surfaces; dead undo |
| 4 | Consistency and Standards | 2 | Mixed language, two close glyphs, inline styling |
| 5 | Error Prevention | 2 | Delete confirmed; single-letter hotkeys fire on buttons |
| 6 | Recognition Rather Than Recall | 2 | 9 icon-only tabs rely on hover title |
| 7 | Flexibility and Efficiency | 4 | Command palette, ⌘1-8/K/B/\, split views mature |
| 8 | Aesthetic and Minimalist Design | 2 | 13+ header controls, ~28 filter options, micro-text |
| 9 | Error Recovery | 1 | Swallowed fetch errors, undo stack never populated |
| 10 | Help and Documentation | 2 | Shortcut modal only; no contextual/onboarding help |
| Total | | 23/40 | Acceptable |

## Design Specificity Verdict

Low. The "Luxury Obsidian & Amber" system is a disciplined but generic dark developer-tool aesthetic, indistinguishable from a Linear/Vercel/AFFiNE pastiche (DESIGN.md itself names them). Nothing is specific to project management or the human+AI differentiator beyond a cube glyph and the seeded whiteboard.

## Priority Issues

- P0 — Mixed language end-to-end (shell EN, gate RO, seed data EN technical jargon).
- P1 — Sub-legible micro-typography (8–9px gantt labels, 10px pills).
- P1 — Icon-only primary navigation (9 unlabeled header tabs).
- P1 — Hick's-law violations (~28 simultaneous filter controls; 9 header view options).
- P2 — Counterfeit undo (UndoManager.push never called) + swallowed fetch errors.

## Persona Red Flags (Alex / Jordan / Sam)

- Alex: dead ⌘Z; presets reset after each pick; no bulk select; single-letter hotkeys misfire.
- Jordan: empty technical seed board; sidebar hidden by default; icon-only tabs; Romanian gate.
- Sam: 8–9px/10px text; --text-muted 4.19:1 and --border-default 1.45:1 fail AA; 2 canvas zoom buttons unlabeled; drag-drop reorder has no keyboard path; user-select:none blocks copy.

## Minor Observations

- lang="ro" vs English title; 🤖 emoji violates SVG-lineart rule; <html> 13.5px baseline; 401 fires anonymously on gate; filter popover fixed offsets overflow narrow windows.
