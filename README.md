# Living room in 3D

Five wide-angle photos taken on a Pixel 10 became a walkable [Three.js](https://threejs.org/) model. The walkthrough lets you revisit each camera position, compare it with the original photo and explore the room in evening light or simulated daylight.

**[Explore the living room on GitHub Pages](https://hnsr.github.io/woonkamer/)** · [Download the offline viewer](https://github.com/hnsr/woonkamer/raw/refs/heads/main/dist/index.html) · [Editable model for Blender](dist/living-room.glb) · [Evening render](dist/evening.png) · [Daylight render](dist/daylight.png)

Open `dist/index.html` locally in a browser with WebGL 2. Drag to look around, click the floor to move and press **C** to slide between the photo and the model.

## From photo to model

| Pixel 10 photo | 3D walkthrough |
| --- | --- |
| ![Entrance looking towards the windows](assets/view0.jpg) | ![Reconstructed entrance view with the two sofas and window lights](docs/images/entrance.jpg) |
| ![TV wall and stereo seen from behind the sofa](assets/view1.jpg) | ![Matching 3D view of the TV wall and stereo](docs/images/tv-corner.jpg) |
| ![Three framed prints above the long sofa](assets/view2.jpg) | ![Reconstructed sofa, reading lamp and gallery wall](docs/images/sofa.jpg) |

## How it was built

1. **Match the cameras.** The wide-angle lens stretches objects near the edges. Window corners, picture frames and ceiling fixtures were marked across the five photos. A [Python script](tools/fit.py) adjusted the camera positions, lens distortion and room dimensions together until those landmarks lined up.
2. **Set the scale.** The three-door [IKEA BESTÅ](https://www.ikea.com/nl/en/p/besta-tv-bench-with-doors-white-laxviken-white-s19421798/) provided a 1.80 m reference. The resulting room measures roughly **4.60 × 5.28 m**, with a **2.66 m ceiling**. The sofas use estimated KIVIK footprints.
3. **Build the details.** The [room](src/room.js) and [upholstery](src/seating.js) were modeled in code, down to the curtain folds and cushion piping. The four framed prints came from the photos, straightened to fit their frames. A [wood grain generator](tools/oak.cpp) produced the oak floorboards.
4. **Recreate the light.** An [Embree ray tracer](tools/illuminate.cpp) calculated direct light and three bounces of reflected light for each lighting setup. The browser reuses those calculations and updates reflections in the windows, TV and floor as the camera moves.

## The room from above

Press **P** to orbit the cutaway or select **Top view** to inspect the layout. All five photos were taken at night, so the daylight and exterior scenery are illustrative.

![Daylight cutaway showing the seating arrangement, TV wall and estimated room dimensions](docs/images/daylight-plan.jpg)

<details>
<summary>Controls and file formats</summary>

| Action | Control |
| --- | --- |
| Look around | Drag the room |
| Move | Click or tap clear floor, or use WASD or the arrow keys |
| Zoom | Scroll or pinch |
| Visit a camera position | Pick a thumbnail or press 1–5 |
| Compare with a photo | Press C, then slide the divider |
| Change the lighting | Press L or use the moon or sun button |
| Inspect the layout | Press P, then drag to orbit or select Top view |
| Return to the current camera | Press Escape |
| Save a render | Select the camera icon |

The standalone viewer includes reduced copies of the five photos with their metadata removed. The GLB contains the geometry, materials, textures and five cameras. The lighting and live reflections are specific to the viewer.

</details>

<details>
<summary>Rebuilding the project</summary>

GitHub Pages serves the `docs/` folder on `main`. The build writes identical standalone viewers to `dist/index.html` and `docs/index.html`. Commit both after rebuilding.

Run `npm ci` and `npm run build` to assemble the standalone viewer from the included assets. Geometry is in metres in `src/room.js`. The origin is at floor level where the TV wall meets the window wall. X points toward the prints, Y points up and Z points toward the entrance.

After changes to geometry or light sources, run `npm run bake` before rebuilding. The offline baker uses a C++17 compiler, OpenMP and the Embree 4 runtime on Linux. It calculates direct light and three diffuse bounces. The separate `tools/fit.py` landmark fit uses NumPy. The source texture extraction script uses ImageMagick and the original files under `photos/`. The oak texture generator is in `tools/oak.cpp`.

`npm test` checks the local viewer with network access disabled. `npm run previews` captures the two PNGs and exercises animated transitions. `npm run export` writes and checks the GLB. These scripts use Chrome at `/opt/google/chrome/chrome` by default. Set `CHROME_PATH` to use another Chromium installation.

</details>
