---
name: skins-generator
description: Create original Open Block Blast skins as standalone TypeScript modules using the public skin authoring API. Use when creating, designing, generating, or adding game skins, procedural block artwork, visual themes, materials, palettes, decorative motifs, or cosmetic appearances.
compatibility: Open Block Blast TypeScript/Vite repository; no extra packages or network required.
---

# Create One Open Block Blast Skin

Use this skill only for skin authoring. A skin is trusted, reviewed, build-time TypeScript, not a sandboxed runtime plugin.

## Workflow

1. Read [the actual API](references/skin-api.md), then [design rules](references/design-rules.md), then [the working template](references/template.ts).
2. Read only the relevant example if needed: [wood grain](references/examples/woodcraft.ts), [embossed hearts](references/examples/lovely-hearts.ts), [star geometry](references/examples/starlight.ts).
   Reference `.ts` imports are written for their **destination** `skins/<id>/skin.ts`, not their location under `skills/`.
3. Define a distinct, original artistic identity: board, HUD, seven visual mappings, material and one legible motif. Internal IDs never force a particular visible hue.
4. Create exactly one file: `skins/<requested-slug>/skin.ts`. Use `defineSkin()` and import from `../../src/ui/skin-api`. Put any local artwork helper functions in that file.
5. Run `npx tsc --noEmit`, `npx vitest run`, and `npm run build`. Report only results actually observed. If possible, inspect a browser gallery thumbnail and board at phone size.
6. Reply with the path to the single new skin file, a short art description and verification results.

No registration edits are necessary: `src/ui/skins.ts` discovers `skins/*/skin.ts` with `import.meta.glob` at build time. The gallery, random choice, settings persistence, cached board/tray/fragment sprites and fallback update automatically.

## Boundaries

- Normally do not inspect unrelated application files. The API documentation and template are the contract. Inspect shared code only if a real compatibility issue cannot be resolved from them.
- Do not edit the registry, renderer, effects engine, game core, settings, storage, other skins, build configuration, tests or dependencies for a new skin request. For an explicitly requested edit to an existing skin, edit only its own file.
- Do not use `Math.random()` inside any drawing callback. Procedural artwork must be deterministic, small, bounded and side-effect-free. Do not add independent animation loops or timers.
- Do not use network requests, dynamic remote imports, `eval`, `new Function`, localStorage, IndexedDB, user photos, DOM mutation, private game data, or gameplay RNG inside a skin. Do not install packages or create unbounded caches.
- Canvas save/restore calls must be balanced. `helpers.beginTile()` saves and clips; pair it with `ctx.restore()`. Hooks are not a security boundary. Review community-contributed code before merging.
- If the API truly cannot express the request, state the precise limitation rather than silently changing shared infrastructure.

Do not implement cosmetic RNG, per-block variants, rarity, unlocks or user-supplied executable skins. Those are outside this skill.
