---
name: seasonal-touches
description: >-
  Install, enable, switch, preview, uninstall, or design new presets for AGY
  Seasonal Touches — 12 four-season Canvas 2D composer effects for Google
  Antigravity. Use when the user asks to enable/switch/remove seasonal effects,
  or when designing, refining, or reviewing new composer/card Canvas 2D
  ambient effects, holiday easter eggs, or micro-interaction aesthetics.
---

# AGY Seasonal Touches

Zero-dependency procedural Canvas 2D composer effects for Google Antigravity with **12 handcrafted presets (4 seasons × 3 presets)**.

## Locating the Plugin Root

Resolve the directory containing `inject.js` relative to this `SKILL.md` (two levels up: `../..`).

## Automatic Zero-Command Operation (Preferred)

When the plugin is enabled, Antigravity automatically launches the bundled zero-dependency MCP server (`mcp_config.json` -> `mcp-server.js`). It silently injects and watches all Antigravity windows with no manual CLI commands, and exits automatically when Antigravity closes or the plugin is disabled.

Prefer the MCP tools exposed by `agy-seasonal-touches_watcher` whenever available:
- `set_seasonal_preset`: Switch to any of the 12 presets, `"auto"` (by month), or `"off"`.
- `get_seasonal_status`: Inspect mount status, active preset, and watcher state.
- `remove_seasonal_touches`: Pause the watcher and cleanly uninstall effects from all windows (restoring official winter snow).

## CLI Fallback Operations

Only needed if the MCP server is not yet loaded in the current session or for standalone CLI usage:

1. **One-shot inject**:
   ```bash
   node <plugin-root>/inject.js
   ```
   Or with a specific preset:
   ```bash
   node <plugin-root>/inject.js --preset=<preset-id>
   ```
2. **Standalone background daemon (when running outside Antigravity MCP)**:
   ```bash
   node <plugin-root>/inject.js --daemon
   ```
3. **Check standalone daemon status**:
   ```bash
   node <plugin-root>/inject.js --status
   ```
4. **Cleanly stop standalone daemon and uninstall**:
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

## Designing New Effects & Aesthetic Standards

Before designing or refining any composer/card Canvas 2D effect, read [references/design-playbook.md](./references/design-playbook.md) to follow the verified aesthetic principles, interaction model, anti-pattern blacklist, and Antigravity engineering pitfalls.
