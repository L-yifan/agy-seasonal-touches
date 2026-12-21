---
name: seasonal-touches
description: Install, enable, switch, preview, or uninstall AGY Seasonal Touches — 12 four-season Canvas 2D composer effects (Spring/Summer/Autumn/Winter) for Google Antigravity. Use when the user asks to enable seasonal composer effects, switch season presets (sakura, rain, dandelion, starry night, tide, firefly, maple, ginkgo, sky lantern, snow, fireworks, fairy lights), start the background watcher, or remove seasonal effects.
---

# AGY Seasonal Touches

Zero-dependency procedural Canvas 2D composer effects for Google Antigravity with **12 handcrafted presets (4 seasons × 3 presets)**.

## Locating the Plugin Root

Resolve the directory containing `inject.js` relative to this `SKILL.md` (two levels up: `../..`).

## Common Operations

1. **Enable with background auto-reinject daemon (recommended)**:
   ```bash
   node <plugin-root>/inject.js --daemon
   ```
   To start with a specific preset immediately:
   ```bash
   node <plugin-root>/inject.js --daemon --preset=<preset-id>
   ```
2. **One-shot inject (no background process)**:
   ```bash
   node <plugin-root>/inject.js
   ```
3. **Check daemon status**:
   ```bash
   node <plugin-root>/inject.js --status
   ```
4. **Cleanly stop daemon and uninstall from all Antigravity windows**:
   ```bash
   node <plugin-root>/remove.js
   ```
5. **Offline 1:1 preview playground**:
   Open `<plugin-root>/preview.html` in any browser to compare all 12 presets across Dark and Light themes.

## Available Preset IDs (12)

- **Spring**: `spring-sakura`, `spring-rain`, `spring-dandelion`
- **Summer**: `summer-meteor`, `summer-tide`, `summer-firefly`
- **Autumn**: `autumn-maple`, `autumn-ginkgo`, `autumn-lantern`
- **Winter**: `winter-snow`, `winter-fireworks`, `winter-lights`

## Prerequisite Note

CDP injection requires Antigravity to be launched with a remote debugging port (creating `DevToolsActivePort`, e.g., `--remote-debugging-port=9222`). If `inject.js` reports `DevToolsActivePort` not found, guide the user to restart Antigravity with `--remote-debugging-port=9222` or pass `--port=<port>` explicitly. Never modify Antigravity binaries or shortcuts without asking the user first.
