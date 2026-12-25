# Assets

Each `.js` file is a classic script that adds base64 WebP images to `window.RV_ASSETS`, because a page
opened from disk is not allowed to read separate image files into WebGPU textures.

All sources are from [Poly Haven](https://polyhaven.com), released under
[CC0](https://polyhaven.com/license).

| File | Name | Source |
|------|------|--------|
| `campsite-sky.js` | `sky` | [pretoria_gardens](https://polyhaven.com/a/pretoria_gardens) HDRI |
| `cabin-materials.js` | `gravel` | [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02) |
| `cabin-materials.js` | `oak` | [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) |
| `cabin-materials.js` | `floor` | [laminate_floor_02](https://polyhaven.com/a/laminate_floor_02) |
| `cabin-materials.js` | `linen` | [rough_linen](https://polyhaven.com/a/rough_linen), desaturated for tinting |
| `cabin-materials.js`, `lumber.js` | `reclaimed`, `pine` | [planks_brown_10](https://polyhaven.com/a/planks_brown_10), recoloured board by board |

The sky is stored as an 8-bit image plus a gain map (`skyMax` is the brightest value). Its sun was
removed; `cabin.html` puts it back as a directional light at the same position and strength.

`preview-*.webp` are path-traced screenshots of the two diagrams, used on the index page.
