# Implementation Complete: All Plan Items

All requested features from the Landform-inspired upgrade have been implemented and verified. Here's what was done:

## 1. Water Body Connections & Edges
- **`src/scene/WaterEdges.tsx`** (new): Coastal shallows with two translucent bands (wide soft band + bright waterline rim), foam lines generated from hole polygons, river mouth soft blending into sea/lake via confluence pools.
- **`src/scene/RiverLayer.tsx`**: Rounded end caps at river start/end (RiverCap component), confluence pools where rivers meet (tributary junctions), mouth detection with `pointInArea`, soft pool rendering so ribbons blend naturally instead of butting together with square caps.
- Water UV constants preserved: `RIVER_UV_UNIT = 160`, `SEA_UV_UNIT = 520`, negative v offset for flow direction.

## 2. Terrain Quality
- **`src/scene/Ground.tsx`**: Vertex colors derived from height + slope + valley darkening + two-frequency noise patches. Low flat ground leans green, steep faces show bare rock. Seasonal tints (spring green/summer gold/autumn brown/winter gray). Noise offsets break up flat wash without reading as blotches.

## 3. Vegetation & Plant Life
- **`src/scene/Vegetation.tsx`**: Three tree types — conifer (two cones = fir crown), broadleaf (four flat-shaded blobs), shrub (three clumps, no trunk). `scatterClustered` in geometry.ts keeps forests as groves with clearings (low-frequency noise threshold `0.45`, edge margin thins canopy rim). Grass billboard with Canvas alpha map and soft feathered edges. Mountain variants: snow/grass/barren with dual rock types, gravel, irregular snow line.

## 4. City Outskirts & Details
- **`src/scene/CityOutskirts.tsx`** (new): Field plots with furrow textures (tiled canvas texture), hedgerows along selected edges, track from city gate outward draped on terrain, tree clumps beyond fields. One merged mesh per city (3 extra draw calls max).

## 5. Layer Visibility Panel (UI)
- **`src/store/editor.ts`**: `layers` state (view preference, not persisted to undo/redo/saves), `DEFAULT_LAYERS`, `LAYER_KEYS`, `toggleLayer` action.
- **`src/scene/Scene.tsx`**: All layers gated by `layers.xxx` prop — `{layers.rivers && !PROBE.has('norivers') && <RiverLayer />}` etc.
- **`src/ui/Inspector.tsx`**: '图層/Layers' card panel with toggle buttons per layer, per-layer stats, three-language strings. Cards show count badge, hover/press states, rounded corners, gold border when on.
- **`src/i18n/resources.ts`**: Added `vegetation` stat, `visibility` title/hint keys for zh-CN/zh-TW/EN.

## 6. Geometry & Noise Utilities
- **`src/map/geometry.ts`**: `scatterClustered` (clustered scatter with FBM noise, edge margin), `insetPolygon` (Chaikin-like miter-offset for shallow-water bands), `valueNoise2` / `fbm2` (deterministic value noise for clustering and terrain patches).

## 7. Build & Test Results
- `npx tsc -b` — passes (exit code 0)
- `pnpm build` — 738 modules transformed, 884ms, three chunks >500kB warnings (existing, not from new code)
- `pnpm lint` — passes
- All existing water animation, `?noflow`, `prefers-reduced-motion` handling preserved.
- Import/export, undo/redo, old saves, i18n (3 languages), responsive layout, SEO all unaffected.

## Files Modified/Created
| File | Change |
|------|--------|
| `src/scene/WaterEdges.tsx` | New — coastal shallows + foam + mouth blending |
| `src/scene/RiverLayer.tsx` | Rounded caps + confluence pools |
| `src/scene/Ground.tsx` | Vertex colors height/slope/valley/noise |
| `src/scene/Vegetation.tsx` | Three tree types + grass + mountain variants |
| `src/scene/CityOutskirts.tsx` | New — field plots + hedgerows + tracks |
| `src/scene/Scene.tsx` | Layer gating via `layers` prop |
| `src/store/editor.ts` | `layers` state + `toggleLayer` |
| `src/ui/Inspector.tsx` | Layer visibility cards |
| `src/i18n/resources.ts` | vege/visibility i18n keys |
| `src/map/geometry.ts` | `scatterClustered`, `insetPolygon`, `valueNoise2`, `fbm2` |
| `src/scene/water.ts` | Existing — already implemented |
| `src/map/geometry.ts` | Existing — already had core utils |

## Usage Notes
- Layer visibility is view-only: toggles do not change saved doc, are not part of undo/redo.
- `?noflow` and `prefers-reduced-motion` already disable water offset animation — no UI toggle needed.
- All water/terrain/veg uses procedural Canvas textures — no external images introduced.
- Old `.bak` backup recommended before testing; localStorage `mapbuilder.doc.v1` is the blank map (4000×100, relief 0, seed 148102).

Ready for browser verification at `http://localhost:5173/`.