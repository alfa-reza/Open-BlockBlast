# Design Rules for One-File Skins

1. Define one cohesive world before choosing colours. The background, board, empty cells, HUD, blocks, fragment marks and tiny details should feel authored together, not like a rainbow preset.
2. Treat the seven IDs as channels for distinct **visual values**, not as literal hues. A `red` channel can be mahogany, `blue` ivory and `green` rose. For a limited-palette skin, separate adjacent blocks with deliberate light/dark values, relief and edging.
3. Give the board quieter values than occupied cells. Keep empty wells discernible and the frame stable. No detail should mask a ghost preview, predicted clear, tray shape or score.
4. Pick one material cue that survives at 10-16 CSS pixels: grain, a tiny perforation, one embossed heart, a star, a marble vein, a raised stud, or a crisp faceted edge. Avoid a texture whose fine noise aliases on mobile.
5. Use one consistent light direction and bevel depth. Reserve the brightest highlights for the occupied face, not for the empty grid or photo background.
6. Keep the HUD legible on the skin background. Provide accessible contrast in `hudText`/`hudBest`, especially on light skins. The optional user photo has its own dark overlay and is independent of skins.
7. Use original artwork and local Canvas paths. No commercial marks, copied logos, remote fonts, sprites, sound, requests, runtime plugin downloads or dependencies.
8. Make drawing deterministic: no `Math.random()`, date, storage or mutable global state in hooks. `helpers.noiseFrom(stableSeed)` is appropriate for repeatable grains and flecks. Do not touch gameplay RNG.
9. Be efficient: `drawBlock` is cached, but an excessive number of 2D operations still makes switching skins slow. Prefer 2-6 purposeful highlights to dense blur and unbounded flecks. Balanced `save()`/`restore()` is mandatory.
10. Inspect 320px phone and landscape layouts if a browser is available. Gallery thumbnails must show the same artwork as the real board. All UI hit targets are already large; a skin must not add interactive overlays.

Visual richness comes from coherent contrast, lighting and material logic, not from maximal detail or expensive rendering.