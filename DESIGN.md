---
name: Cypher
description: Python Code Intelligence & Knowledge Graph Platform
colors:
  bg: "#06070b"
  bg-deep: "#04050a"
  panel: "#0b0d14"
  panel-2: "#0e1119"
  panel-3: "#12151f"
  text: "#e9ebf2"
  text-2: "#a2a8ba"
  text-3: "#6d7387"
  accent: "#7c5cff"
  accent-2: "#4d9fff"
  success: "#3ddc97"
  warning: "#ffb84d"
  danger: "#ff5c7a"
typography:
  display:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  mono:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "8px"
  md: "10px"
  lg: "14px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "10px 15px"
---

## Overview

Cypher uses a dark-first, high-contrast developer interface built on deep obsidian surfaces (`#06070b`, `#0b0d14`), crisp 1px borders, Inter Variable for UI copy, and JetBrains Mono Variable for code, file paths, and metrics.

## Colors

- **Backgrounds:** `--bg` (`#06070b`), `--panel` (`#0b0d14`), `--panel-2` (`#0e1119`), `--panel-3` (`#12151f`)
- **Text:** `--text` (`#e9ebf2`), `--text-2` (`#a2a8ba`), `--text-3` (`#6d7387`)
- **Brand & Semantic:** `--accent` (`#7c5cff`), `--accent-2` (`#4d9fff`), `--success` (`#3ddc97`), `--warning` (`#ffb84d`), `--danger` (`#ff5c7a`)

## Typography

- **UI Sans:** `Inter Variable` with `cv02`, `cv03`, `cv04`, `cv11` font features.
- **Code/Data Mono:** `JetBrains Mono Variable` for file paths, line numbers, graph IDs, and tabular metrics.

## Layout

- Responsive container padding (`px-4 sm:px-6 lg:px-8`), collapsible mobile drawer sidebar on `< lg` viewports, and zero horizontal overflow at `360px`+.

## Elevation & Depth

- Subtle 1px borders (`--border`, `--border-strong`) with restrained card shadows; avoid nested cards and heavy glow halos.

## Shapes

- Consistent `10px` radius for buttons/inputs and `14px` (`--radius`) for panels/cards.

## Components

- Unified `.btn`, `.card`, `.input`, and modal primitives defined in `frontend/src/index.css` and `frontend/src/components/ui/`.

## Do's and Don'ts

- **Do:** Use solid text colors, consistent spacing rhythm, and single-level cards.
- **Don't:** Use gradient text, nested cards, one-sided accent bars on rounded boxes, or fixed-width layouts that overflow on mobile.
