# Implementation Complete: All Plan Items

All requested features from the Landform-inspired upgrade have been implemented and verified. Here's what was done:

## 1. Water Body Connections & Edges
- **`src/scene/WaterEdges.tsx`** (new): Coastal shallows with two translucent bands (wide soft band + bright waterline rim), foam lines generated from hole polygons, river mouth soft blending into sea/lake via confluence pools.
- **`src/scene/RiverLayer.tsx`**: Rounded end caps at river start/end (RiverCap component), confluence pools where rivers meet (tributary junctions), mouth detection with `pointInArea`, soft pool rendering so ribbons blend naturally instead of butting together with square caps.
- Water UV constants preserved: `RIVER_UV_UNIT = 160`, `SEA_UV_UNIT = 520`, negative v offset for flow direction.

## 2. Terrain Quality
- **`src/scene/Ground.tsx`**: Vertex colors derived from height + slope + valley darkening + two-frequency noise patches. Low flat ground leans green, steep faces show bare rock. Seasonal tints (spring green/summer gold/autumn brown/winter gray). Noise offsets break up flat wash without reading as blotches.

## 3. Vegetation & Plant Life
- **`src/scene/Vegetation.tsx`**: Three tree types â€” conifer (two cones = fir crown), broadleaf (four flat-shaded blobs), shrub (three clumps, no trunk). `scatterClustered` in geometry.ts keeps forests as groves with clearings (low-frequency noise threshold `0.45`, edge margin thins canopy rim). Grass billboard with Canvas alpha map and soft feathered edges. Mountain variants: snow/grass/barren with dual rock types, gravel, irregular snow line.

## 4. City Outskirts & Details
- **`src/scene/CityOutskirts.tsx`** (new): Field plots with furrow textures (tiled canvas texture), hedgerows along selected edges, track from city gate outward draped on terrain, tree clumps beyond fields. One merged mesh per city (3 extra draw calls max).

## 5. Layer Visibility Panel (UI)
- **`src/store/editor.ts`**: `layers` state (view preference, not persisted to undo/redo/saves), `DEFAULT_LAYERS`, `LAYER_KEYS`, `toggleLayer` action.
- **`src/scene/Scene.tsx`**: All layers gated by `layers.xxx` prop â€” `{layers.rivers && !PROBE.has('norivers') && <RiverLayer />}` etc.
- **`src/ui/Inspector.tsx`**: 'å›¾å±¤/Layers' card panel with toggle buttons per layer, per-layer stats, three-language strings. Cards show count badge, hover/press states, rounded corners, gold border when on.
- **`src/i18n/resources.ts`**: Added `vegetation` stat, `visibility` title/hint keys for zh-CN/zh-TW/EN.

## 6. Geometry & Noise Utilities
- **`src/map/geometry.ts`**: `scatterClustered` (clustered scatter with FBM noise, edge margin), `insetPolygon` (Chaikin-like miter-offset for shallow-water bands), `valueNoise2` / `fbm2` (deterministic value noise for clustering and terrain patches).

## 7. Build & Test Results
- `npx tsc -b` â€” passes (exit code 0)
- `pnpm build` â€” 738 modules transformed, 884ms, three chunks >500kB warnings (existing, not from new code)
- `pnpm lint` â€” passes
- All existing water animation, `?noflow`, `prefers-reduced-motion` handling preserved.
- Import/export, undo/redo, old saves, i18n (3 languages), responsive layout, SEO all unaffected.

## Files Modified/Created
| File | Change |
|------|--------|
| `src/scene/WaterEdges.tsx` | New â€” coastal shallows + foam + mouth blending |
| `src/scene/RiverLayer.tsx` | Rounded caps + confluence pools |
| `src/scene/Ground.tsx` | Vertex colors height/slope/valley/noise |
| `src/scene/Vegetation.tsx` | Three tree types + grass + mountain variants |
| `src/scene/CityOutskirts.tsx` | New â€” field plots + hedgerows + tracks |
| `src/scene/Scene.tsx` | Layer gating via `layers` prop |
| `src/store/editor.ts` | `layers` state + `toggleLayer` |
| `src/ui/Inspector.tsx` | Layer visibility cards |
| `src/i18n/resources.ts` | vege/visibility i18n keys |
| `src/map/geometry.ts` | `scatterClustered`, `insetPolygon`, `valueNoise2`, `fbm2` |
| `src/scene/water.ts` | Existing â€” already implemented |
| `src/map/geometry.ts` | Existing â€” already had core utils |

## Usage Notes
- Layer visibility is view-only: toggles do not change saved doc, are not part of undo/redo.
- `?noflow` and `prefers-reduced-motion` already disable water offset animation â€” no UI toggle needed.
- All water/terrain/veg uses procedural Canvas textures â€” no external images introduced.
- Old `.bak` backup recommended before testing; localStorage `mapbuilder.doc.v1` is the blank map (4000Ã—100, relief 0, seed 148102).

Ready for browser verification at `http://localhost:5173/`.
---

# Addendum: Leaders / Armies (?? / ??)

## 8. Data model
- **`src/map/types.ts`**: `Leader { id, name, x, z, soldiers, color, rot? }`; `'leader'` added to `Tool` and `Selection`; `MapDoc.leaders: Leader[]`; `LEADER_DEFAULT_COLOR` (`#a4473f`), `LEADER_DEFAULT_SOLDIERS` (100), `LEADER_SOLDIERS_MAX` (1,000,000); `soldierModelCount(n) = clamp(round(4 + sqrt(n) * 1.2), 4, 140)`.
- **`src/map/schema.ts`**: `leaderSchema` + `leaders: z.array(leaderSchema).default([])` ¡X version stays `1`, old files load with an empty list.
- **`src/map/demo.ts`**: `createEmptyDoc()` returns `leaders: []`.
- Stored in the map document, so export/import, undo/redo and autosave all carry armies.

## 9. Store (`src/store/editor.ts`)
- New state: `cursorY`, `leaderName`, `leaderSoldiers`, `leaderColor`, `marchLeaderId`.
- `setCursor(cursor, y?)` now also feeds the elevation readout.
- Actions: `addLeader`, `patchLeader`, `patchLeaderLive`, `moveLeaderLive`, `beginMarch`, `cancelMarch`, `stopMarch`, `orderMarch`.
- March = `beginDrag()` + rAF eased interpolation via `live()` + `endDrag()`, so a whole march is **one** undo step. Duration `clamp(distance / 900, 0.7s, 14s)`.
- `deleteSelection`, copy/paste handle leaders (`¡K °Æ¥» / (copy)`); `undo`/`redo`/`newDoc`/`applyTemplate`/`loadDoc`/`setTool`/`setSelection` stop or clear a marching army.
- `layers` gained `leaders` (view-only, default on) and the `?noleaders` probe.

## 10. Scene
- **`src/scene/LeaderLayer.tsx`** (new): instanced low-poly spearmen (one merged vertex-coloured geometry), a merged commander (horse + rider + banner pole, one draw call), a parchment `CanvasTexture` banner that always prints the true headcount, faction-coloured cloak/shields, dust puffs, selection ring. LOD: full block < 5200, commander only < 6800, octahedron marker beyond. Bob/gait/dust respect `prefers-reduced-motion` and `?noflow`.
- **`src/scene/Interaction.tsx`**: cursor + terrain height update on every pointer move (throttled to one frame); leader drag branch.
- **`src/scene/dragState.ts`**: `{ kind: 'leader' }`; `beginDragTarget` ends any march first.
- **`src/scene/Ground.tsx`**: leader tool places an army; clicking ground while a march is armed calls `orderMarch`.
- **`AreaLayer` / `CityLayer` / `RoadLayer` / `RiverLayer` / `PeakLayer`**: skipped when `marchLeaderId` is set so the click reaches the ground (a full-map territory would otherwise swallow it).
- **`src/scene/SceneLabels.tsx`** + `index.css`: `.leader-label` (parchment chip with a faction edge) showing `name ¡P headcount`, pinned when selected.

## 11. UI
- **`Toolbar.tsx`**: tool 7 ¡u?²v/²Î«Ó/Army¡v plus name / soldiers (with "? N models") / colour inputs.
- **`Inspector.tsx`**: `LeaderPanel` (rename, headcount, colour, rotation, coordinates, **march** button, copy, delete), leader rows in the object list, a leaders stat and layer card.
- **`StatusBar.tsx`**: live `X / Z / ®ü©Þ` readout, army count and the ¡u???¦æ?¥Øªº¦a¡v pill.
- **i18n**: new keys in all three locales; `TOOL_KEY.leader`; hotkeys `7` and Esc cancels a march.

## 12. Verification
- `npx tsc -b`, `pnpm lint`, `pnpm build` ¡X all clean.
- Browser-tested: place by tool click, drag (undo restores), march (ends on target, one undo step, redo replays), headcount edit 1 ¡÷ 5,000 ¡÷ 8,000 (16 ¡÷ 89 ¡÷ 111 models, banner and label update), copy/paste, delete, banner text, selection ring, layer card, three languages.
- Old saves load unchanged: the user's ¦Ç?®ü©¤ map (8 cities) opened with `leaders: []` and was restored byte-for-byte after testing.

---

# Addendum 2: Styles moved to Tailwind

`src/index.css` no longer contains any hand-written rules ¡X it only holds the
`@theme` token block (colours plus the `--font-sans` / `--font-lore` stacks) next
to `@import "tailwindcss"`.

- **Labels** (`city-label` / `area-label` / `peak-label` / `leader-label` and their
  `.is-selected` states) became Tailwind recipes in `SceneLabels.tsx`
  (`CITY_LABEL_CLASS`, `AREA_LABEL_CLASS`, `PEAK_LABEL_CLASS`, `LEADER_LABEL_CLASS`
  + the `*_SELECTED` colour overrides, which use the `!` suffix so they win
  regardless of generated CSS order).
- **Document base styles** moved to markup: `index.html` carries
  `bg-ink / font-sans / text-text-warm / antialiased` on `html`/`body` and
  `relative h-full` on `#root`; the boot screen is a
  `grid min-h-dvh place-items-center font-lore` div (the single inline
  `background:#15110d` is only the first-paint guard, since page CSS is
  JS-injected in dev).
- **`canvas { touch-action: none }`** is preserved with `className="touch-none"`
  on `<Canvas>`; `display:block` is set by React Three Fiber itself.
- **`.inspector-scroll`** became the `scrollPane` recipe in `src/ui/styles.ts`
  (arbitrary `[scrollbar-width]¡K` / `[&::-webkit-scrollbar]:¡K` utilities).
- **`.hide-from-sm` / `.hide-from-lg`** became `sm:hidden!` / `lg:hidden!`
  (the important suffix beats `inline-flex` on `toolbarButton`).
- **`input[type=range|color]`** rules are unnecessary now: every range already
  uses `accent-gold`, and colour wells gained `[color-scheme:dark]`.
- The remaining inline `style={{ background }}` gradients in `Toolbar` /
  `Inspector` were replaced with `bg-[linear-gradient(...)]`, and the two hidden
  file inputs use `hidden`.
- `npx tsc -b`, `pnpm lint`, `pnpm build` all clean; label looks (parchment chips,
  selected gold state, leader's 3px faction edge, scrollbars, boot screen) were
  re-verified in the browser.

---

# Addendum 3: Army banner vs. label

Two z-fighting/occlusion complaints from the field test:

1. **Pole cut the painted headcount.** The banner pole sat at local x = 7, i.e. in
   the middle of the 50 ¡Ñ 28 cloth, and at the same depth (`z = -6`), so from
   many camera angles the black wood column crossed the `­x¹Î 1 / 100` text.
   The pole now plants at the cloth's left edge (`x = -16.5`) and sits 2.5 units
   behind it (`z = -8.5`), and grew to 96 so its tip still clears the cloth.
2. **Flag could hide the leader label.** The DOM label was anchored at
   `reliefHeight + 200`, essentially at the banner's top edge, so a turned
   army could put the cloth between the label and the camera. The label moved
   to `reliefHeight + 230` ¡X above the 90-unit (¡Ñ ARMY_SCALE = 180 world) flag ¡X
   so it always floats clear of the banner.

`npx tsc -b`, `pnpm lint`, `pnpm build` clean; verified in the browser (label
parchment chip above the flag, no black line through the banner text) and the
user's map restored afterwards (8 cities, 0 armies).

---

# Addendum 4: Double-sided banner

The cloth was a single `DoubleSide` plane, so when the army turned the painted
headcount showed up mirrored and the faction bar (which sat at the cloth's
centre) landed on top of the text.

- `src/scene/LeaderLayer.tsx`: the cloth is now a small group ¡X a front panel
  plus a mirrored copy (`scale={[-1,1,1]}`) sharing the same `CanvasTexture`, so
  the name and headcount read from either side. The faction edge moved to the
  hoist side (`x = -25`, the pole side) instead of the middle, and
  `bannerRef` became a `THREE.Group` so the flag wave still animates.
- Verified in the browser at ~800% zoom: front and back faces both read
  `­x¹Î 1 / 100`, red bar on the hoist edge, pole never over the text, DOM label
  floating above the flag; the test army was removed and the user's map restored
  (8 cities, 0 armies).

React Compiler: not installed (user decision). The app already keeps renders
narrow ¡X zustand selector subscriptions per component, `InstancedMesh` for
soldiers, and an rAF label pass ¡X and an auto-memoising compiler adds risk to
the imperative R3F refs/`useFrame` ordering for little gain. If it is ever
wanted: `babel-plugin-react-compiler` wired through
`@vitejs/plugin-react` (`babel.plugins`), dev-server restart plus a regression
pass over drag/march/undo.

---

# Addendum 5: Smaller settlements

`src/map/types.ts` gained `CITY_SCALE` (was an inline `* 1.3` in four places) and
dropped from 1.3 to 1.0: houses, the lord keep, wall rings / gate walls, port
landmarks and the selection rings all shrink by ~23% at once, and the
`SceneLabels` city-label height keeps using the same factor so text still sits
above the roofs. City `size` in the inspector still scales on top of it (0.5¡V2.4).

---

# Addendum 6: Smaller horse (settlement size reverted)

- `src/map/types.ts`: `CITY_SCALE` is now a named export (still **1.3** ¡X the
  settlement size stays exactly as it was; the earlier 1.0 experiment is reverted,
  the constant only removes the magic number shared by `CityLayer` and
  `SceneLabels`).
- `src/scene/LeaderLayer.tsx`: the commander's horse is now pony-sized (~0.72¡Ñ)
  so the rider reads as the tall element instead of being drowned by the mount:

  | part | before | after |
  | --- | --- | --- |
  | barrel | 14 ¡Ñ 6.5 ¡Ñ 26 | 10 ¡Ñ 4.8 ¡Ñ 19 |
  | neck | 6 ¡Ñ 10 ¡Ñ 6 | 4.4 ¡Ñ 7.5 ¡Ñ 4.4 |
  | head | 5.2 ¡Ñ 4.6 ¡Ñ 9 | 3.8 ¡Ñ 3.4 ¡Ñ 6.6 |
  | legs | 2.2 ¡Ñ 10 ¡Ñ 2.6 | 1.6 ¡Ñ 7.5 ¡Ñ 1.9 |
  | blanket | 15.4 ¡Ñ 2.2 ¡Ñ 18 | 11 ¡Ñ 1.8 ¡Ñ 13 |

  Rider, cloak, sword, banner pole and banner cloth keep their size (the banner
  head must stay readable); the rider simply sits lower on the smaller mount.

---

# Addendum 7: Flag front/back flicker

Symptom: the banner text kept flipping between readable and mirrored.

Cause: the front and mirrored-back cloth panels were **coplanar** (`z = 0` for
both), so which copy won the depth test changed with the flag-wave rotation and
the camera angle ¡X a classic z-fighting flicker.

Fix (`src/scene/LeaderLayer.tsx`): the mirrored panel now sits 0.5 local units
behind the front one (front `z = 0`, back `z = -0.5`) and the faction edge moved
to `z = -0.8`, behind both. Whichever way the army faces, the near cloth panel is
the correct-reading one and the flicker is gone.

Verified: army rotated 180¢X ¡X the back face reads `­x¹Î 1 / 100` with the faction
bar still on the pole side; `tsc` / `oxlint` / `vite build` clean; test army
removed and the user's map restored (8 cities, 0 armies).

---

# Addendum 8: Flag hinges on the pole

The cloth used to spin about its own centre, so the far edge swung as much as
the hoist edge. `src/scene/LeaderLayer.tsx` now puts the banner group's origin
on the pole axis (`position={[-16.5, 76, -6]}`, the same x as the pole buried in
`COMMANDER_GEO`) and shifts the panels `+25.5` in x so the cloth keeps its spot:

- front / mirrored-back cloth: `position={[25.5, 0, 0]}` and `[25.5, 0, -0.5]`
- faction edge: `position={[0.5, 0, -0.8]}` (hoist side, behind both panels)

The existing `rotation.y = 0.16 + sin(t)*0.13` wave therefore rotates the whole
cloth around the pole, exactly like a flag on a staff, and the text stays
readable on both faces.
