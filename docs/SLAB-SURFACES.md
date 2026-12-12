# Slab2 regional surfaces

**Layers → Slab surfaces** opens 27 published regional depth grids. Choose a region, enable its surface, color by signed depth or PDF depth standard deviation, adjust opacity, and locate it inside the Earth. Mouse clicks and touch taps on the exposed mesh inspect the nearest retained vertex. The coordinate form also inspects masked nodes. Original depth, uncertainty, dip, strike and thickness XYZ files can be downloaded from the inspector.

The implementation contains 1,021,034 finite grid nodes and 293,656 supplementary nodes. It loads one region at a time. Desktop meshes connect adjacent valid nodes. Mobile meshes use every second node only when all intervening cells are finite. Missing source cells remain open. The supplementary branches open as separate points. The optional interpolated fold uses depth rows from the original CSV. Their original CSV files are available for inspection.

X-ray exposes subsurface geometry. Orbital picking rejects a mesh hidden behind the Earth. Cutaway uses true depth and preserves the slab's actual three-dimensional shape. The separate earthquake/contour profile projects its corridor onto the section plane; these are different representations. Leaving the section restores the prior display depth scale. Scientific view, publication captures and camera recordings include the surfaces and source evidence.

## Overturned branches

Choose **Explore 3D fold** in Izu-Bonin, Kermadec, Manila or Solomon Islands. **Scan** moves the gold highlight through published depth rows over 20 seconds. Pause at any row, tap the surface or use **Probe** to select a source node. The depth gradient spans the selected supplement and the contours repeat every 50 km. **Inspect** shows all nine values at the selected node. **Save row** exports the original fields, segment pairs, source hashes and one-based data row numbers. Null indicates a missing value.

For a global view, enable **Show slab surface**, **Show overturned branches** and **Interpolate fold on globe**. Tap an exposed triangle to inspect its closest source vertex. Turn off interpolation to compare against the point cloud.

The application infers display triangles from the order of the samples. It walks each consecutive pair of depth rows in file order, choosing the shorter available diagonal. It rejects steps over 2.25 km in depth, edges over 5 km along a contour and cross-row edges over 6 km using horizontal chord distance and depth change. These display limits apply before any radial exaggeration. The source supplies no triangle indices. Faces stay separate from the regular grid, uncertainty envelope and earthquake distance calculations. No seam between models is inferred.

| Supplement | Depth rows | Display triangles | Isolated points |
| --- | ---: | ---: | ---: |
| Izu-Bonin | 148 | 193,680 | 0 |
| Kermadec | 110 | 161,365 | 0 |
| Manila | 135 | 131,094 | 0 |
| Solomon Islands | 192 | 95,399 | 2 |

## Source and restoration

The source is the original March 2018 archive from [Hayes (2018), Slab2, USGS data release](https://doi.org/10.5066/F7PV6JNV), with [publication DOI](https://doi.org/10.1126/science.aat4723). The [official USGS landing page](https://www.usgs.gov/data/slab2-a-comprehensive-subduction-zone-geometry-model) identifies CC0 1.0. The [ScienceBase record](https://www.sciencebase.gov/catalog/item/5aa1b00ee4b0b1c392e86467) supplies `Slab2Distribute_Mar2018.tar.gz`.

- Archive length: 140,213,438 bytes.
- SHA-256: `3f53a835bfff6196eb89912deed131855fc525dc5e1332f2c5459b1e3b9f7b1d`.
- First receipt by this application: `2026-09-13T14:21:09.658Z`.
- Pin: `config/slab-surfaces.json`, including each original and converted file hash.
- Retained archive, receipt, catalog metadata and original text files: `data/geology/slab2-volume/`.
- Browser grids: `public/assets/slab-surfaces/`, 154,193,756 bytes across all regional grids and supplements.

From the project root, use Node 24 and Python with NumPy:

```powershell
node scripts/download-slab-volume.mjs
python scripts/setup-slab-surfaces.py
```

Use the available Python executable's absolute path if needed. NumPy is already present in this workspace's bundled Python; no additional package was installed for this converter. This is a separate restoration step from `node scripts/setup.mjs`. ScienceBase ignored HTTP Range for this archive; interrupted initial downloads restart, while a complete verified archive is reused. Restoration uses the retained application's receipt and source hash from the pin if the local receipt file is absent. It does not invent an earlier observation receipt for a newly changed source.

The converter reads selected archive members without extracting arbitrary paths. It validates matching field coordinates, regular axes, cell counts and masks. A repeat conversion must reproduce the existing pin. Derived files are hash-checked before atomic replacement. Browser and server readers verify their hashes; original-file downloads are also hash-checked.

## Values and limitations

XYZ grid depths use the source's negative-down sign and are negated once to signed positive-down kilometres. Positive depths lie below the mean-radius sphere; negative depths lie above it. Supplementary CSV depths already use positive-down values and are retained. The sphere has radius 6,371.0088 km; no ellipsoid correction or physical-boundary repair is applied. Display exaggeration does not alter source values.

Actual coordinate spacing is 0.05° in 22 regions and 0.02° in Hindu Kush, Manila, Muertos, Pamir and Puysegur. The original coordinates determine spacing, even where general source descriptions say 0.05°. Sixty-one Muertos grid nodes have negative signed depths, reaching approximately −2.66831 km. They remain inspectable and are flagged, not clamped to zero.

Source values are stored as Float32 little-endian. The grid fields are depth, PDF depth standard deviation, dip, strike and thickness. NaN is missing, not zero. Standard deviation is not thickness, earthquake probability or a calibrated confidence interval. Depth colors saturate at 0–700 km; uncertainty colors at 0–50 km; missing uncertainty is grey.

Izu-Bonin, Kermadec, Manila and Solomon Islands have supplied supplementary nodes. The nine original fields are `lon,lat,depth,strike,dip,dz1,dz2,dz3,thickness`. `dz1` supplies the displayed PDF uncertainty; the other source fields remain in the original download. Signed smoothing adjustments are not repaired. Solomon Islands retains 21 missing `dz1` values and 21,758 missing `dz2`/thickness values.

This archive is independently pinned from the existing ArcGIS contour layer. Matching region names do not establish identical source versions or point inventories. These surfaces do not establish measured boundaries, stress, pressure transfer, local crust structure, earthquake causation or forecasting skill. A source-defined join between the grid and overturned branches remains unavailable. The uncertainty volume covers the regular grid only.

## Inspect a depth uncertainty volume

**Show depth ±1 SD volume** draws both uncertainty bounds on Earth and closes exposed grid edges with gold walls. A cell requires finite depth and valid uncertainty at all its corners, including intervening nodes when using a coarser stride. Missing cells stay empty. The volume spans the radial locations of the two bounds. It does not encode a probability density inside that range.

**Explore 3D uncertainty** opens an independent true-scale cutaway at full grid resolution. The slider advances from south to north through valid latitude rows. The camera follows the probe during a scan. **Fit all** shows the complete region and starts the slice at the southern edge. **Side** frames the current section. Drag to rotate, pinch or scroll to zoom, or focus the canvas and use arrows, plus, minus and Home.

**Inspect** returns to the selected source node. **Save slice** exports JSON with the grid hash, receipt time, row, probe column, signed depths and standard deviations in km, displayed bounds, and adjacent column pairs. Use these pairs to reconstruct the section without joining disconnected segments. Longitude wraps into the range from −180° up to 180°. Independent cutaway controls do not modify the globe's active depth scale.

Run `node scripts/slab-volume-check.mjs` after setup to verify the hashes and check both mesh strides. For the entire volume and each possible cut, the script checks that each directed triangle edge has a matching reverse edge.

## Earthquake comparisons

**Compare with Slab2** checks the epicenter against the geographic extent and valid cells of each candidate region. The longitude calculation wraps across the date line. The inspector offers a choice wherever several regional grids qualify. If no complete depth and uncertainty cell contains the epicenter, it reports the coverage gap. The app does not extrapolate across the mask.

- **Vertical offset** uses the event's catalog depth minus the modeled depth. Positive means deeper. The interpolation uses longitude and latitude weights on the grid triangle containing the epicenter. The same weights interpolate the source standard deviations for the displayed ±1 SD comparison.
- **Nearest surface** searches the complete regular depth mesh of the selected region. It measures the minimum Cartesian distance to the triangular faces, including edges and corners, on the application's mean-radius sphere. This point can lie outside the visible slice. This measurement excludes interpolated fold faces.

Both markers remain visible through the mesh. The cut and probe move between source rows, while the quake stays at its original location. Choose **Quake** to return to the selected measurement after moving the slice. **Save slice** includes the event, cutoff, active measurement, source triangle indices, interpolation weights, both distances and the coordinates of the nearest point. Triangle indices count from zero in the retained south-to-north grid. The displayed range describes uncertainty in the model depth. It does not incorporate earthquake origin error or establish fault membership.

## AI and acceptance

Local Qwen and ChatGPT-authenticated Astra receive a selected grid node, units, source hashes and limitations. The server rejects mixed contexts, invalid coordinates, changed grid hashes and cutoffs before the receipt. Historical Earth may display the static model for reference, with a later-reference label; its AI explanation is disabled and delayed answers are withheld at ineligible cutoffs.

An actual Qwen answer initially described positive Kermadec depth as above the reference radius. The server now supplies the selected depth direction explicitly and requires its phrase in the answer. This targeted check avoids requiring insignificant Float32 digits to be copied verbatim; it is not general factual validation. Fresh actual Qwen and Astra answers correctly describe both Kermadec +8.78208 km below and Muertos −0.0872254 km above the reference radius. The deterministic values remain visible independently of AI availability.

The 62-test suite passes. `scripts/slab-surfaces-check.mjs` passed eight fresh Chrome/WebKit desktop, phone and landscape contexts, with actual GPU differences, numerical vertex radii, region switching, source/figure hashes and section depth restoration. `scripts/slab-surfaces-integration-check.mjs` passed four desktop/touch contexts: selection, orbital occlusion, retry after a controlled failed asset, delayed replay withholding and a real Chrome recording stopped by a layer change while retaining original evidence. All 27 grids independently passed hashes, finite-node counts and triangulation. Original station/waveform picking and oblique-section workflows also passed in both engines after the shared picking integration. Removing the decorative X-ray wireframe reduces clutter without changing source geometry; fresh render and scientific-mode checks pass. An isolated restoration retained the original receipt, reproduced all 27 grids and rejected a changed conversion without replacing a working asset. A clean restart retained the source pin and the valid, unchanged 282-record forecast ledger. These are browser checks, not physical-device performance, Safari rotation or full visual-quality acceptance.
