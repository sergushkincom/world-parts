# world-parts — project passport

world-parts is a design prototype: find a spare part in a 3D scan of a plant, not in a spreadsheet. Live at [world-parts.sergushkin.dev](https://world-parts.sergushkin.dev).

Prototype only. The segmentation is mocked. Not affiliated with SpAItial. The long description, the screens, and the design decisions are in the [README](../README.md). This file is the short map, and the part that has to stay true when behaviour changes.

## Who it is for

A maintenance engineer who has a part number, or a name from an invoice, and needs to know which room has it and whether the scan can show the exact machine or bin. Some rooms are scanned. One is generated. One is inventory only. The interface says which is which.

## Status

Shipped on `main` and on the live site:

- Parts list, plant plan, four scanned rooms (workshop, storeroom, production hall, corridor), one generated office, and a loading bay that is not scanned yet.
- Search by name or part number. A hit in a scanned room, or in the generated office, opens that object with its card. A hit in the loading bay stays on the plan.
- Split view: the parts table and the room side by side, selection in the URL (`?view=split&part=`). A wide screen (900px and up) opens here, on the still frame, and **Open live 3D** loads the scan. A phone opens the list. `?view=list` is the list on any screen. From 1280px the table next to the room shows every column. Status labels wrap when there is no room.
- Live 3D on PlayCanvas (SOG). Still frame is the default and the fallback. Orbit and Walk. An idle tour when nothing is framed. Measure draws a tape between two points. In Walk, a floor path runs to the selected part.
- While Live 3D loads, a blueprint of the room draws with the download, then the scan fades over it. Reduced motion is a short fade over the finished outline.
- Object callouts in Live 3D. The still frame keeps the pill labels.
- State in the URL (`room`, `object`, `part`, `q`, `view`, `pin`) so a link opens the same place.
- **Copy view.** In Live 3D, the view pill has a link button. It copies a URL with the current camera, Walk or Orbit, the section cut, and the selected object. Opening that link switches to Live 3D, restores that mode and the cut, and eases the camera into that view. The button shows **Copied** for a moment. On the still frame the button is greyed and says why. Reduced motion jumps instead of easing. A link from before `move` and `cut` still opens the camera in Orbit with the scan whole.
- **Section cut.** In Live 3D, the **Section** button in the view pill, or `C`, opens the Section bar above the view controls. It starts closed, so Live 3D opens as before. X, Y and Z choose the axis. The slider moves a plane through the room and hides the scan it has passed, so equipment beyond the cut shows through. Splats on the plane take a pale edge. Reset clears the cut at once. Closing Section, with the button, `C` or Esc from inside the bar, puts the scan back whole. The slider, the axis and Reset take the keyboard, and the slider takes a touch drag. The still frame has no cut. Copy view stores the cut, and opening a link with a cut opens the bar and puts the plane back.
- **Batch scan.** On the plan, and in the room panel, Scan rooms walks the rooms that have a capture. Before it starts, the card shows the rooms, the parts, and a rough time for the selected server. While it runs, each room shows its progress and the parts found so far. Cancel stops the pass and keeps what was already found. The office is generated, and the loading bay has no capture, so they stay out. The preview is quicker than the time on the card. Reduced motion skips the bar's slide and the plan's pulse.
- **Generated office.** I built one small office with Infinigen 2.0.0a5 on the CPU: an unfurnished room, two desk setups, and wall storage. Cycles rendered a still. The plan marks the office `generated`, not `scanned`. Search can open it. Live 3D stays off: there is no splat. A full-room GLB export stalled on Infinigen's helper meshes, so I did not commit a mesh. The loading bay is still inventory only.
- **Focus.** In Live 3D, framing an object keeps its splats in full colour and dims and desaturates the rest of the scan. The camera eases to that object. Back, or Esc, eases back to the camera from before the first object of that visit and restores the colour. Reduced motion jumps. The way back is this visit only. The still frame and the split view do not do this.
- **Room map.** A small top-down map in the bottom-left of the scene draws each object as a shape, and a dot with a view cone for the camera. The cone follows the camera in Live 3D, a few times a second, and stays at the door on the still frame. Click a shape, or focus it and press Enter, and the camera flies to that object the same way Focus does. Arrow keys move between shapes. Hide collapses the map to an icon. Reduced motion jumps. The split view does not show it.
- **View cube.** In Live 3D, a small cube in the top-right of the scan copies the camera as you look around. Click Front, Back, Left, Right, Top or Bottom and the camera eases to that side. Orbit keeps the look-at point. Walk turns where you stand. **Reset** under the cube, or `R`, returns the home view. Reduced motion jumps. The still frame does not show it. The split view does.
- **Halftone lens.** In Live 3D, the **Lens** button in the view pill, or `H`, puts a circular loupe on the scan. Inside the circle the same frame prints as a black-and-white halftone of dots on cream paper. The rest of the scan stays as it is. Drag the loupe, or focus it and use the arrow keys. Home puts it back. Esc, the button, or `H` hides it. It starts hidden, so Live 3D opens as before. Reduced motion drops the paper grain. The still frame has no lens. The split view does not show it.
- Location links in the parts list and the footer links have a tap area of at least 24px. They look the same.

## Copy view link

The button reads the live camera and writes it into the query as `cam`, with the mode as `move` and the cut as `cut`.

`cam` is six numbers, position then target, two decimals: `px,py,pz,tx,ty,tz`. Position is where the camera stands. Target is where it looks. In Orbit that target is the focus point, so the zoom survives. In Walk the focus is stale, so the target is a point along the view.

`move` is `orbit` or `walk`. Opening the link selects that control, and the flight uses it: Orbit keeps the saved height and zoom, Walk stands at eye height and faces the saved direction. A missing or unknown `move` opens in Orbit, which is what an older link does.

`cut` is `axis,metres`, two decimals, for example `z,4.20`. The axis is X, Y or Z. The metres are how far the plane has travelled in from the outside of the room. Zero is off, and the axis is still restored, so the control matches. A missing or nonsense `cut` leaves the scan whole. A distance past the far wall stops on that wall.

The selected object is the open card, or the framed object, or the only selected row. It is the existing `object` parameter (the concept when that name is unique in the room, otherwise the id). A part and a search string stay on the link when they still belong to that object.

Example shape: `/?room=workshop&object=pump&cam=0.00,1.60,-2.00,0.00,1.20,-6.00&move=walk&cut=z,4.20`

A `cam` that is not six finite numbers, that sits farther than 80 units from the origin, or that looks nowhere, is ignored. The room still opens. `move` and `cut` are applied on their own, so a bad camera does not drop a good cut.

The camera eases with the same flight Find uses. The idle tour stays off while `cam` is set, so it does not pull the view away. Choosing a different object drops `cam`, and the camera flies to that object as usual. `move` and `cut` stay on the link. Share room link, in the More menu, still copies whatever is in the address bar.

Code: `lib/view-link.ts` parses and formats `cam`, `move` and `cut`. The room route in `hooks/use-hash-route.ts` carries them. `components/world/view-pill.tsx` is the button. `components/world/room-view.tsx` restores the mode and the cut. `components/world/splat-view.tsx` flies there once the world is ready.

## Focus

Framing an object in Live 3D (a callout, Find, or `F`) is a visit. The object's splats stay in their captured colour. The rest of the cloud is dimmed and desaturated, in the same work-buffer pass as the hover tint. The camera eases to the object's pose. Back, on the left of the view, and Esc leave the visit: the camera eases back to where it stood before the first object, and the scan returns to full colour. Another object in the same visit does not replace that way back.

Esc still clears Measure, or closes the shortcut list, before it leaves focus. On the still frame, Esc is unchanged. Reduced motion jumps both flights; the colour change is immediate either way. A copied `cam` link does not store the way back. Opening one still frames the object and mutes the rest, with no Back until a later visit starts.

The split view does not enter focus. Its part rows already own the camera.

Code: `lib/focus-mode.ts` is the mute and the remembered pose. `components/world/focus-back.tsx` is the button. `components/world/splat-view.tsx` flies and applies the look.

## Section cut

Section is closed until you ask for it: the button in the view pill, next to Measure, or `C` in Live 3D. Opening it puts the keyboard on the slider. Closing it, with the same button, `C`, or Esc while the bar has focus, sets the plane back to zero, so the scan is never cut with no control on screen. The axis is kept for next time. A link with a real cut opens the bar on arrival. A link at zero, or no cut, leaves it closed. On the still frame the button is greyed and says why.

X, Y or Z. The slider is how far the plane has travelled in from the outside of the room, in metres. Zero is off.

X hides the positive-X side. Y hides everything above the plane. Z hides the door side, toward the camera at z = 0. The plane then stays put while you look around. Splats within a tenth of a metre of the plane, on the side that stays, take a pale edge so the cut reads. Reset clears the cut at once. There is no extra motion to reduce: the plane follows the slider.

X and Z run between the calibrated walls. Y is a band around the scan camera, not a measured ceiling. The still frame has no cut. The split view does not show the control. Copy view stores the axis and the metres, and opening that link puts the plane back.

Code: `lib/section.ts` is the plane, and when the bar opens or closes. `components/world/section-cut.tsx` is the control. `components/world/view-pill.tsx` holds the Section button. The clip and the edge are a PlayCanvas splat shader in `components/world/splat-canvas.tsx`.

## View cube

In Live 3D, a small cube sits in the top-right of the scan. Each frame it copies the camera, so Front, Back, Left, Right, Top and Bottom stay in step with the room. Click a face and the camera eases to look from that side. Orbit keeps the current look-at point and distance. Walk turns where you stand. Top looks down. Bottom looks up. **Reset** under the cube returns the home view, the same as `R`. Reduced motion jumps. If a card is open on a wide screen, the cube steps left of the card. The still frame does not show it. The split view does.

Code: `lib/view-cube.ts` is the face pose and the CSS matrix. `components/world/view-cube.tsx` draws the cube. `components/world/splat-canvas.tsx` reports the camera axes. `components/world/splat-view.tsx` flies on a face click.

## Halftone lens

Lens is closed until you ask for it: the button in the view pill, next to Section, or `H` in Live 3D. The loupe opens a little left of centre. Drag it, or focus it and nudge with the arrows. Shift moves further. Home returns the start place. The print follows the camera, so orbiting or walking changes the dots. The still frame has no lens. The split view does not show the control. Copy view does not store the lens.

The dots are a halftone-dot pass adapted from Paper Shaders (Apache-2.0). The live canvas copy, the circular clip, and the loupe are written here.

Code: `lib/halftone-lens.ts` is the size and the clamp. `lib/halftone-shader.ts` is the print. `lib/halftone-draw.ts` copies the splat canvas and draws the circle. `components/world/halftone-lens.tsx` is the loupe.

## Known gaps

- Copy view does not restore a measurement, the idle tour, or the halftone lens.
- The find-a-part Playwright spec does not open Live 3D. Headless Chromium has no WebGL, so the camera flight is covered by the `cam` unit tests, Walk or Orbit and the cut by `lib/view-link.test.ts`, and focus mode's way back by `lib/focus-mode.test.ts`, not by that spec.
- The room map places a workshop object from its measured pose. Other rooms sketch the still-frame mask into the walls until Live 3D has lifted a centre, and that centre then replaces the sketch. The sketch keeps left and near. It is not a measured plan.
- The split view does not show the room map. Clicking a shape, and Enter, are covered on the still frame by `e2e/room-map.spec.ts`. The flight itself is the focus-mode camera.
- The section cut's Y extent is a band around the scan camera, not a measured floor and ceiling. Headless Chromium has no WebGL, so the plane is covered by `lib/section.test.ts`, not by the find-a-part spec.
- The view cube is Live 3D only. Headless Chromium has no WebGL, so face poses and the home matrix are covered by `lib/view-cube.test.ts`, not by the find-a-part spec.
- The halftone lens is Live 3D only. Headless Chromium has no WebGL, so the loupe's place is covered by `lib/halftone-lens.test.ts`, and the still frame greying the control by `e2e/halftone-lens.spec.ts`, not by the find-a-part spec.
- The office is a generated still. Object outlines are hand-placed on that still, the same way as the other rooms. There is no splat, so Live 3D, Measure, Section, Focus, the view cube and the lens stay off there. The office plan calibration uses the Infinigen room size, not a measured scan.

Deliberately absent, as the README records: real segmentation, true 3D masks, search beyond the demo records, procurement, auth, and persistence beyond this browser.

## How to run

```bash
pnpm install
pnpm dev
```

Open `/?room=workshop`, switch to Live 3D, move the camera, choose Walk or Orbit, and set a section cut if you want one. Use **Copy view link**. Paste the link in a new tab. The world loads at the door, then the camera eases to the saved view in that same mode, with the plane where it was. An older link, without `move` or `cut`, still opens in Orbit with the scan whole. Open **Section** in the view pill, or press `C`. Choose **X**, **Y** or **Z** and drag the slider to move a plane through the scan. **Reset** puts the scan back, and closing Section does the same. Frame an object: it stays in colour, the rest of the scan fades to grey, and **Back** or Esc returns the camera.

The room map is the bottom-left corner. Click a shape, or focus it and press Enter. On the still frame the picture moves to that object. In Live 3D the camera flies, and the dot follows as you look around. Hide collapses the map.

The view cube is the top-right corner of Live 3D. It turns with the camera. Click a face to look from that side. Reset under the cube returns the home view.

Open **Lens** in the view pill, or press `H`. Drag the loupe over the scan. Inside it the frame prints as a halftone. Esc hides it.

On the plan, **Scan rooms** shows the rooms, the parts and a rough time before it starts. Cancel keeps the parts already found. The office and the loading bay stay disabled.

Open `/?room=office` for the generated still. The plan label says `generated`. Live 3D stays greyed.

Node 22. pnpm. Checks:

```bash
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run test:e2e
```

CI is `.github/workflows/ci.yml`. Cost guard is `.github/workflows/cost-guard.yml`: a pull request fails if middleware or proxy, `force-dynamic` SSR, an Edge OG route, or unguarded image optimisation appears.

## Rules

- MIT for the code (`LICENSE`). The world files and stills are not under that licence.
- No real brands, no real part numbers. Data in `lib/data.ts`.
- One change per pull request. The owner merges.
