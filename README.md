# RV Diagrams

Interactive 3D diagrams for RV electrical systems, path traced in the browser. Plain HTML files, no build step.

## Diagrams

### `battery-box.html` — Battery Box Structure

An interactive 3D visualization of an RV battery box showing the physical layout and wiring of a dual LiFePO4 battery bank.

**What it shows:**

- Wood frame (edge-beam cube construction with 4 corner posts, bottom rails, top rails)
- Bottom EVA foam isolation pad
- 2x 100Ah 12V LiFePO4 batteries wired in parallel
- Brass terminals on each battery (positive and negative)
- Top foam buffer pads + top retention beam (2x4 lumber)
- Positive and negative bus cables linking the parallel bank
- Output (+) and output (−) leads exiting through the side walls

**Controls:**

| Input | Action |
|-------|--------|
| Drag | Rotate the view |
| Scroll / Pinch | Zoom in/out |
| Hold still | Path trace the view |
| Hover over a part | Show component name, material, and description |

The scene auto-rotates until you interact with it.

**System specs shown:**

| Spec | Value |
|------|-------|
| System voltage | 12V / 24V |
| Battery type | LiFePO4 Lithium |
| Battery count | 2x 100Ah (parallel) |
| Frame material | 2x4 lumber |
| Padding | Closed-cell EVA foam |
| Bus cable | 2 AWG |
| Output leads | 4 AWG |

### `cabin.html` — Airstream Safari 25′ Cabin

An interactive walkthrough of a 2003 Airstream Safari 25′ (Model 25A floorplan, modified
with a king-bed conversion at the rear and a U-shaped front dinette).

**What it shows:**

- Curved aluminium shell with windows, tandem axle, A-frame tongue, propane cover and rooftop A/C
- Entry door that swings open, and a camera move that steps you inside
- Exterior matched to photos of the real trailer: window layout, corner stone guards, hatches, lettering and club number, with its white Land Cruiser 200 at the hitch (plates left blank)
- First-person cabin: galley, fridge column, corner end table, mid-bath (shower, lavatory, toilet), wardrobes, U-dinette and king bed
- Bathroom door (swings out into the aisle) and a roll-up shower door
- Curb-side awning that extends and retracts; reflective riveted aluminium shell with rock guard and stone guard
- Roof cutaway view of the whole layout from outside

**Controls:**

| Where | Input | Action |
|-------|-------|--------|
| Outside | Drag / Scroll / Pinch | Orbit and zoom |
| Outside | Click entry door | Open it, click again to step inside |
| Inside | Drag | Look around |
| Inside | WASD / Arrow keys | Walk |
| Inside | Click floor | Walk there (routes through the bath doorway) |
| Inside | Click a door | Open or close it; walking out the entry door returns outside |
| Anywhere | Hold still | Path trace the view |

Buttons in the navigation panel do the same things and jump between rooms.

**Dimensions are approximate.** Every size lives in the `L` layout block and the
`OPENINGS` list at the top of the script, in inches, measured from the centre of the
cabin floor. They were scaled from the factory floorplan (calibrated on its labelled
32″×78″ beds and 31⅝″×42″ dinette), so swap in tape measurements as you take them.

## Usage

Open any HTML file directly in a browser. No server is needed, but keep `render-kit.js` and
`assets/` beside the pages, and stay online: the rendering libraries and fonts come from CDNs.

```bash
open battery-box.html
```

## Rendering

`render-kit.js` is shared by all the diagrams and renders each view in two ways:

- **While anything moves:** real-time WebGPU with soft shadows, screen-space global illumination
  and temporal anti-aliasing. The cabin adds baked light probes and live reflection captures.
- **When the view rests:** GPU path tracing of the same scene, cleaned up by Intel Open Image Denoise.

The **Render** readout at the top right shows which one is on screen; click it to turn path tracing
off or on. Browsers without WebGPU fall back to WebGL 2 and stay on the real-time view.

| Query switch | Effect |
|--------------|--------|
| `?raster` | Start with path tracing off |
| `?webgl` | Force the WebGL 2 fallback |
| `?spp=64` | Set the samples per pixel |

The first visit is the slow one: the browser downloads the libraries (and about 4.5 MB of textures
for the cabin) and compiles the shaders. Later visits reuse both.

## Tech Stack

- [Three.js r188](https://threejs.org/) — WebGPU renderer and TSL shaders
- [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) — path tracing and picking
- [oidn-webgpu](https://github.com/pissang/oidn-webgpu) — denoising
- Vanilla HTML/CSS/JS — zero build tooling
- Google Fonts: Share Tech Mono, Rajdhani, IBM Plex Sans
- Textures and sky from Poly Haven, see [assets/README.md](assets/README.md)

## License

See [LICENSE](LICENSE).
