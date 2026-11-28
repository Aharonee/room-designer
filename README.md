# Closet Planner

**Live app:** https://aharonee.github.io/room-designer/

A static web app for laying out rooms and designing closets, wardrobes and shelving, then placing them in the room and checking the result in 3D. It runs entirely in the browser: no server or account, and the data stays on your device.

- **2D plan:** draw walls or rectangular rooms, drag corners and walls, and add full-height niches, partial recesses, doors and windows. Doors can be hinged, pocket (slides into the wall), sliding (two glass panels, e.g. a balcony door) or barn (slides along one face).
- **Ceilings:** each room has a ceiling height (its lowest wall unless you set one), and you can draw lowered-ceiling areas such as a corridor bulkhead. Anything placed under any part of a lowered area must fit below it. Every wall shows its inside length; click a length and type a value (`3.4m`, `340cm`, `3000+400`).
- **Trace a floor plan:** import a PNG/JPG of an architect's drawing under the plan (image button in the plan toolbar), set its scale by dragging along a length you know and typing it, line it up, lock it, and draw walls over it. The image is saved in the project and in exported files, but is left out of share links and image exports.
- **Closet designer:** split a carcass into columns and rows, fill sections with shelves, hanging rails, drawers, shoe shelves, pull-out baskets or a trouser rack, and choose hinged, sliding or no doors. You get a live front view with dimensions, a 3D preview, design checks (sections with warnings are outlined), a cut list / hardware list with CSV export, and a materials editor for your own boards and colours.
- **Furniture and appliances:** beds, sofas, tables and more, plus a refrigerator, washing machine, dryer, dishwasher, cooker, microwave, wall-mounted TV and air conditioner. Wall-mounted and stacked items have a height above the floor, so a TV over a TV stand or a dryer on a washer is not an overlap.
- **Placement:** closets and furniture snap to walls, corners and each other. Fit checks catch overlaps, items taller than the ceiling (including lowered areas), blocked door swings, a blocked barn-door track and too little room to open doors or drawers. **Fit to gap** resizes a closet to fill a niche.
- **Tools:** measure tool (snaps to corners and wall faces), duplicate (Ctrl+D), arrow-key nudging, and PNG/SVG export of the plan and of closet front views.
- **3D view:** orbit, top-down and walk-through cameras, plus a cut-away "dollhouse" mode.
- **Optional pricing:** prices for boards (per m²), edge banding, hardware and project extras. Nothing about prices appears until you enter one.
- **Saving:** autosaves to IndexedDB. Projects export and import as `.closetplan.json`, single closet designs as `.closet.json`, and price lists separately. **Share links** carry the whole project, compressed, in the URL hash, so it never reaches a server. Each floor is its own project.

| Plan                   | 3D                 | Closet designer                |
| ---------------------- | ------------------ | ------------------------------ |
| ![Plan](docs/plan.png) | ![3D](docs/3d.png) | ![Designer](docs/designer.png) |

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (geometry, closet generator, fit checks, units, migrations)
npm run lint
npm run e2e        # browser tests (Playwright) against the production build
npm run build      # static site in dist/
```

## Deploying to GitHub Pages

The workflow `.github/workflows/deploy.yml` lints, runs unit and browser tests, builds and deploys every push to `master`.

1. Push this repository to GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `master`. The site appears at `https://<user>.github.io/<repo>/`.

The build uses relative asset paths (`base: './'`) and no client-side routing, so it works under any repository name with no extra configuration.

## Where data lives

| What                             | Where                                                                      |
| -------------------------------- | -------------------------------------------------------------------------- |
| Projects                         | IndexedDB (`closet-planner` database), saved about 0.4 s after each change |
| UI preferences (last view, etc.) | `localStorage`                                                             |
| Backups / sharing                | Exported JSON files                                                        |

Cookies are not used: they hold only about 4 KB, and a single room with a closet is already larger than that. Browsers can clear site storage, and Safari does so after 7 days without a visit. To protect against that, the app asks for persistent storage, and the **Export** button becomes **Back up** once a project has gone a week without an export.

## Architecture

```
src/
  core/        Pure TypeScript (no React, no three.js); all logic lives here and is unit-tested
    model/       zod schemas (single source of truth for types), defaults, migrations, sample project
    math/        2D vector math, polygon tests
    plan/        wall graph → mitred wall outlines, room detection, editing ops, snapping
    closet/      section tree → panels/hardware/issues (generate.ts), inserts registry, cut list, templates
    furniture/   built-in furniture catalog (parametric primitive shapes)
    placement/   footprints, wall snapping, fit checks, gap measuring
    pricing/     optional cost estimates
  store/       Zustand stores: document + undo/redo, UI state, IndexedDB persistence, file import/export
  ui/          Generic components (length inputs that accept expressions, parameter editor, dialogs)
  views/       React views: plan2d (SVG editor + tools), view3d (react-three-fiber), closet designer, panels
```

Rules (enforced by ESLint):

- Imports only point down the layers: `views → store → core`. `core` never imports React, three.js or the stores.
- The project is a single plain JSON document in the store. The 2D plan, the 3D scene, the front view, the cut list and the prices are all computed from it and never stored. Derived geometry is memoised by object identity (immer keeps unchanged parts referentially equal).
- Every edit goes through `projectStore.update(recipe)`. A pointer drag is wrapped in `begin()`/`end()` so the whole drag is one undo step.
- All lengths are millimetres internally. Only the UI converts to cm.

### Extending

| To add…                                 | Do this                                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A closet insert (e.g. trouser pull-out) | Create `src/core/closet/inserts/<name>.ts` exporting an `InsertType` (params + `build()` returning panels, solids, hardware and issues) and add it to `inserts/index.ts`. The designer's settings panel is generated from its `params`. |
| A furniture piece or appliance          | Add a `FurnitureType` to `src/core/furniture/catalog.ts` (appliances: `appliances.ts`). Its 2D outline and 3D model both come from `build()`; an `elevation` param raises it off the floor.                                             |
| A plan tool                             | Create `src/views/plan2d/tools/<name>Tool.tsx` implementing `PlanTool` and list it in `tools/index.ts`.                                                                                                                                 |
| A closet template                       | Add it to `src/core/closet/templates.ts`.                                                                                                                                                                                               |
| A field in the data model               | Change the zod schema, bump `SCHEMA_VERSION`, and add a step to `core/model/migrations.ts` so older exports keep importing.                                                                                                             |

## Keyboard shortcuts

`V` select · `W` walls (Shift = 90°, Alt = no snap) · `R` rectangle room · `N` niche · `D` door · `O` window · `E` recess · `C` lowered ceiling · `M` measure · `Q`/`E` rotate the selected object · `Ctrl+D` duplicate · arrows nudge (Shift = 100 mm) · `Delete` · `Esc` · `Ctrl+Z` / `Ctrl+Shift+Z` · `1`–`4` switch views · Space-drag or middle-drag to pan · scroll wheel to zoom.

## Roadmap

**v2: phones and tablets.** Touch gestures (pinch zoom, two-finger pan), a finish button for wall drawing, and a layout built for small screens.

**Later:**

- Corner closet units (L-shaped carcasses)
- Sloped ceilings (attic closets)
- Multiple floors linked in one project
