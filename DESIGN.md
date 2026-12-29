---
name: PMTool Design System
description: Luxury Obsidian & Amber Developer-Grade Design System for Edge Collaboration
colors:
  bg-app: "#08090a"
  bg-canvas: "#0c0d0e"
  bg-sidebar: "#101214"
  bg-surface: "#15181b"
  bg-surface-elevated: "#1d2125"
  bg-surface-hover: "#24292e"
  bg-surface-active: "#2c3238"
  bg-modal: "#181b1f"
  border-subtle: "#1e2227"
  border-default: "#282e35"
  border-emphasis: "#3d454f"
  border-focus: "#f59e0b"
  text-primary: "#f8fafc"
  text-secondary: "#94a3b8"
  text-muted: "#64748b"
  text-faint: "#475569"
  brand-amber: "#f59e0b"
  brand-amber-hover: "#d97706"
  brand-amber-tint: "rgba(245, 158, 11, 0.12)"
  accent-blue: "#38bdf8"
  accent-blue-tint: "rgba(56, 189, 248, 0.12)"
  accent-green: "#10b981"
  accent-green-tint: "rgba(16, 185, 129, 0.12)"
  accent-clay: "#f43f5e"
  accent-clay-tint: "rgba(244, 63, 94, 0.12)"
  accent-purple: "#c084fc"
  accent-purple-tint: "rgba(192, 132, 252, 0.12)"
  accent-pink: "#ec4899"
  accent-cyan: "#06b6d4"
  accent-indigo: "#3b82f6"
  accent-violet: "#8b5cf6"
  accent-deep-purple: "#a855f7"
  accent-red: "#ef4444"
  accent-apple-red: "#ff3b30"
  glass-subtle: "rgba(255, 255, 255, 0.06)"
  glass-medium: "rgba(255, 255, 255, 0.09)"
  note-yellow: "#fef08a"
  note-green: "#bbf7d0"
  note-orange: "#fed7aa"
  note-blue: "#bae6fd"
  note-purple: "#e9d5ff"
  note-dark: "#111827"
  backdrop-subtle: "rgba(0, 0, 0, 0.3)"
  backdrop-overlay: "rgba(0, 0, 0, 0.6)"
  backdrop-deep: "rgba(0, 0, 0, 0.7)"
  shadow-base: "rgba(0, 0, 0, 0.4)"
  shadow-deep: "rgba(0, 0, 0, 0.5)"
typography:
  display-xl:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "32px"
    fontWeight: 700
  display-lg:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "24px"
    fontWeight: 700
  display-md:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "20px"
    fontWeight: 700
  title:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "16px"
    fontWeight: 600
  body:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
  body-compact:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 400
  body-sm:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "12px"
    fontWeight: 400
  caption:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "11px"
    fontWeight: 500
  micro:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "10px"
    fontWeight: 600
  nano:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "9px"
    fontWeight: 600
  code:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
rounded:
  none: "0px"
  xxs: "2px"
  xs: "3px"
  sm: "4px"
  base: "5px"
  md: "6px"
  card: "8px"
  container: "10px"
  lg: "12px"
  xl: "16px"
  pill: "20px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.brand-amber}"
    textColor: "#08090a"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
  button-secondary:
    backgroundColor: "{colors.bg-surface-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  card-task:
    backgroundColor: "{colors.bg-surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "12px"
---

# Design System

## Overview

PMTool uses a high-contrast Obsidian & Warm Amber dark theme designed for extended focus during complex enterprise project execution. The aesthetic blends the tactile, lineart precision of linear developer tools with the spatial freedom of AFFiNE edgeless canvases.

## Colors

- **Surfaces**: Layered depth starting at `#08090a` (app background), moving through `#101214` (sidebar), `#15181b` (default surface/card), to `#1d2125` (elevated cards/headers) and `#24292e` (hover states).
- **Accents**: Primary brand accent is Warm Amber (`#f59e0b`). Functional accents include Sky Blue (`#38bdf8`) for integrations, Emerald (`#10b981`) for completed states and success, Rose/Clay (`#f43f5e`) for blockers/urgent priority, and Violet (`#c084fc`) for AI agents.
- **Canvas Sticky Note Colors**: Warm Yellow (`#fef08a`), Soft Green (`#bbf7d0`), Warm Peach (`#fed7aa`), Sky Light (`#bae6fd`), Soft Purple (`#e9d5ff`), Dark Obsidian Note (`#111827`).
- **Text & Contrast**: High contrast primary text (`#f8fafc`), readable secondary metadata (`#94a3b8`), subdued labels (`#64748b`), and faint borders (`#1e2227` / `#282e35`).

## Typography

- **UI Sans**: `Figtree`, selected for geometric clarity, open counters, and high legibility across the size scale (10px micro, 11px caption, 12px body-sm, 13.5px body, 16px title, 20px-32px display).
- **Monospace**: `JetBrains Mono`, used exclusively for IDs, keyboard shortcuts (`⌘K`, `⌘B`), timestamps, date ranges, and tabular numbers (`font-variant-numeric: tabular-nums`).

## Layout & Spatial Rhythm

- **Scale**: Strict 4px/8px grid system (4px, 8px, 12px, 16px, 24px, 32px).
- **Navigation Shell**: 46px fixed top navigation header, 220px collapsible sidebar (with icon-only compact mode and zero-width Zen mode), and dynamic main viewport accommodating multi-column split views.

## Elevation & Depth

- **Tonal Borders over Heavy Shadows**: In dark mode, 1px subtle borders (`#282e35`) define spatial hierarchy cleanly.
- **Shadow Vocabulary**:
  - Small: `0 1px 2px rgba(0, 0, 0, 0.3)` (resting cards).
  - Medium: `0 4px 14px rgba(0, 0, 0, 0.4)` (hovered cards, dropdown menus).
  - Large / Modal: `0 12px 36px rgba(0, 0, 0, 0.6)` (drawers, dialogs, command palette).

## Shapes

- Radius follows role: `xs` (3px) for micro-badges & keycaps, `sm` (5px) for buttons & input fields, `md` (8px) for cards & flyout menus, `lg` (12px) for modals & canvas containers.

## Components

- **Task Cards**: Clean, self-contained cards with title, priority pill, assignee badge, tags, and progress indicators. Avoid artificial heavy left border accents; use semantic chips and background tints.
- **Universal Context Menus**: Viewport-bounded, backdrop-blurred popover menus triggered by right-click across all views (Kanban, Gantt, Lists, Calendar, Whiteboard), providing quick rename, status toggles, priority selection, reassignment, subtasks, duplication, and deletion.
- **Segmented Mode Switchers**: Capsule tabs with active highlight, smooth state transitions, and keyboard navigation.
- **Presence Avatars**: Circular avatar chips with distinct role borders and live pulse dots for active peers and AI agents.

## Do's and Don'ts

- **Do** use stroke-based monochrome SVG lineart icons with uniform 1.75px stroke width.
- **Do** hardware-accelerate layout transitions using `transform` and `opacity` to avoid reflow thrash.
- **Do** support full keyboard navigation and accessible focus rings (`:focus-visible`).
- **Do** support contextual right-click actions on all tasks and canvas elements with viewport edge containment.
- **Don't** use thick colored vertical borders on cards (AI-generated UI anti-pattern).
- **Don't** mix emoji icons in place of consistent SVG lineart icon components.
- **Don't** animate `width`, `height`, `margin`, or `padding` directly.
