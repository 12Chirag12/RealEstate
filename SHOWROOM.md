# Aranya Spatial showroom

## Run locally

From the existing project directory, run `npm ci` and `npm run dev`. Open [localhost:3000](http://localhost:3000). For production, run `npm run build` then `npm run start`. Deploy to a Node.js host that supports Next.js route handlers. Include the complete `public` directory and `src/app/fonts`.

The location section can use the existing Google Maps configuration from `.env.local.example` and falls back to Leaflet without a Google Maps key. The 3D scene assets and fonts are served locally.

## Run a presentation

Open **Presentation** from the header or **Start guided presentation** in the tower panel. Use **Play** to advance on a timer, **Pause** to hold the current scene, or **Next** to step through the arrival, pool, floor, plan, living room, balcony and booking screen. Use **View settings** for time of day, graphics quality and wireframe. Automatic quality can lower resolution during sustained slow rendering. High and Ultra add ambient occlusion, and Ultra can reflect the scene in the pool in the pool view.

The site visit form exercises the demo API and returns a reference. It does not persist contact details or schedule an appointment. Connect an approved booking or CRM service before collecting real enquiries.

## Where to make changes

| Area | Modified files |
| --- | --- |
| Showroom and navigation | `src/components/SpatialTwinExplorer.tsx`, `ApartmentMiniMap.tsx`, `ShowcaseApp.tsx`, `SiteHeader.tsx` |
| Tour geometry, navigation and lighting | `src/lib/aranyaWebGL.ts`, `apartmentWalkthroughData.ts`, `aranyaEngine.ts`, `aranyaTextures.ts` |
| Property, unit inventory and dossier | `src/data/residences.ts`, `src/app/residences/[id]/page.tsx` |
| Site palette and content | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ArchitectureBlueprintSection.tsx`, `AmenitiesGallery.tsx`, `LocationSection.tsx`, `ClientBriefSection.tsx` |
| Demo booking | `src/components/BookingDialog.tsx`, `src/app/api/inquiries/route.ts` |
| Local media and fonts | `.gitignore`, `public/`, `src/app/fonts/`, [asset register](ASSET_LICENSES.md) |

`src/data/residences.ts` carries the shared tower dimensions, floor count, residence areas, orientations, pricing and availability. `src/lib/apartmentWalkthroughData.ts` carries the room locations, paths, collision bounds and the two guest bathroom door configurations. A future tower with a different massing or apartment footprint still needs corresponding geometry and collision data. Existing furniture packs use glTF and JPEG textures. Draco, Meshopt and KTX2 have not been applied to these packs.


## Verification

- `npm run typecheck`, `npm run build` and `git diff --check` passed. The production build generated 48 residence routes.
- Edge production checks covered all four times of day, Auto/Low/Balanced/High/Ultra, the tower and pool cameras, zoom, wireframe, floor and unit selection, all three finishes, room navigation, the residence deep link, all eight presentation stops, and a successful synthetic site visit request. A malformed inquiry returned HTTP 400.
- All 168 ordered room pairs across the four residence orientations produced collision-aware paths in the route check. Model files and dependent glTF resources were checked locally.
- Desktop screenshots used a 1528 × 682 Edge viewport. Phone screenshots used a 390 × 844 viewport override. The renderer reported approximately 0–4 FPS in the automated Edge session. These readings do not establish performance on an RTX 3050 at 1080p. High and Ultra rendered, and emitted a Three.js shader compiler warning. No browser console errors were captured in the final pass. Long-running GPU memory and physical device tests were not performed.
- The architecture and site remain conceptual. The model includes one furnished guest bathroom, simplified context buildings, vegetation and fixtures. The result should be reviewed on the intended laptop before a live client meeting.

### Screenshot gallery

| View | Captures |
| --- | --- |
| Overview | [Before](showroom-review/before.jpg) · [After](showroom-review/after-overview.jpg) · [High](showroom-review/high-quality.jpg) |
| Lighting | [Morning](showroom-review/morning.jpg) · [Daylight](showroom-review/after-overview.jpg) · [Golden hour](showroom-review/golden-hour.jpg) · [Night](showroom-review/night.jpg) |
| Site and residences | [Pool](showroom-review/pool-ultra.jpg) · [Floor selection](showroom-review/floor-selection.jpg) · [Furnished plan](showroom-review/furnished-plan.jpg) |
| Interior | [Living](showroom-review/living-room.jpg) · [Kitchen](showroom-review/kitchen.jpg) · [Primary bedroom](showroom-review/primary-bedroom.jpg) · [Second bedroom](showroom-review/second-bedroom.jpg) · [Guest bathroom](showroom-review/bathroom.jpg) · [Balcony](showroom-review/balcony.jpg) |
| Presentation and phone | [Presentation](showroom-review/presentation.jpg) · [Phone overview](showroom-review/mobile-overview.jpg) · [Phone walkthrough](showroom-review/mobile-walkthrough.jpg) |

