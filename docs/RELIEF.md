# Terrain and bathymetry

## Light and depth on the globe

The cinematic globe uses the verified 9′ ETOPO grid to shade land and seafloor. The renderer derives east and north slopes and local ridge or valley contrast from neighboring cells. Sampling wraps at the antimeridian. A northwest fill keeps terrain visible on the night side. Turning on **Scientific** removes this shading. Turning on surface relief separately changes the geometry.

The display texture uses four channels and occupies 11.52 MB before mipmaps. Measurements still use the original signed elevations. No additional source download is needed. Figures and recordings retain the shading method with the relief reference.

Clouds use a static composite. The renderer samples it at four illustrative heights along each viewing ray. This gives the clouds depth as you orbit. The layer provides no observations of weather, cloud altitude or volcanic plumes.

With the local server running and Playwright browsers installed, run `node scripts/globe-lighting-check.mjs` to capture Pacific and Americas views, exercise the lighting controls and test horizon visibility in desktop Edge and phone-sized WebKit.

## Local 3D terrain

**Explore 3D terrain** opens a separate, rotatable view centered on the selected event. It uses the verified regional tiles described below. **Cutaway** switches between a slice through the epicenter and the full surface. Drag the slider to move the cut from north to south. **Sweep** animates the same spatial cut, with pause and resume controls. With reduced motion enabled, use the slider. The sweep keeps time fixed.

The block starts at 320 km across and widens for deeper events. Each of its 181 × 181 vertices takes the nearest ETOPO elevation at that location. A local azimuthal equidistant projection preserves surface distances from the epicenter. The source panel reports vertex spacing. The scale bar measures horizontal distance parallel to the screen. The grid on the sides marks depth and conveys no geological layering.

The selected event stays visible even when the cut moves past it. Other points come from the filtered catalog at opening time and appear through the retained terrain down to the bottom of the block. The count compares those visible with all nearby earthquakes in the footprint. Geological context and earthquake depths use a shared visual zero. Catalog depth datums can differ from EGM2008. Exaggeration changes terrain heights and seafloor depths only. Use 1× for comparisons, especially offshore.

Drag or use arrow keys to rotate. Pinch, scroll or use + and − to zoom. Home resets the camera. **Reset** also restores the epicenter cut and 1× terrain. Close with Escape or the × button to return to the globe.

![Mobile view of a 601.7 km deep earthquake south of Fiji with the cut at the epicenter](images/local-terrain-mobile.png)

## Earthquake location uncertainty

Select a USGS earthquake and open **Explore 3D terrain → Location errors**. The app checks the saved event detail or retrieves it on demand. **Zoom to source** moves the camera to the reported hypocenter. Drag to inspect the shape from another direction. **Zoom out** returns to the block. The legend identifies the three colored semi-axes. Open **USGS source and limits** to see the angles, publication and receipt times and download the original event detail.

Horizontal and vertical errors are separate source fields. The renderer draws an ellipsoid only when the product also supplies all three ordered, positive semi-axis lengths and all three orientation angles. The [USGS product converter](https://ghsc.code-pages.usgs.gov/users/zcloutet/pdl/coverage/gov.usgs.earthquake.distribution/QuakemlProductCreator.java.html) converts the first two errors to kilometers and preserves the QuakeML axis lengths in meters. The renderer converts those lengths to kilometers and applies the intrinsic Z, Y, X rotations defined in [QuakeML Basic Event Description §3.3.9](https://quake.ethz.ch/quakeml/docs/latest?action=AttachFile&do=get&target=QuakeML-BED.pdf#page=17) in north, east, down coordinates before converting to the block frame.

The shape describes location uncertainty. It gives no rupture dimensions or shaking distances. No probability coverage is inferred. Raising the terrain leaves the depth and axes at 1×. The shell stays whole when the cut includes the center and disappears when the center is excluded.

The event ID, revision, time, coordinates and depth must agree. The app checks the source hash and skips deleted or later origin products. Strict replay also requires a local receipt by the cutoff. Revised replay marks later downloads. View-only devices can inspect matching receipts in the host’s recent USGS detail history (up to 40 records). No external retrieval runs from a viewer.

## Volcano locations and nearby earthquakes

Open **Explore 3D terrain** from a USGS status, Smithsonian weekly report or Holocene catalog entry that has source coordinates. The source record must be available by the selected observation time. The header distinguishes separate USGS ground and aviation values, a weekly reporting category, and a static catalog reference. Warnings flag failed or stale source checks and older publications. The view keeps the source and filtered earthquakes fixed while open. Close and reopen to pick up a newer check.

Volcano views open on the full surface with 5× relief in cinematic mode and 1× in scientific mode. The triangle follows the elevation of the nearest ETOPO cell, which may differ from a surveyed summit. The middle slider position cuts through the source coordinates. **Reset** restores the opening camera, surface and relief scale. The animated sweep changes the cut position only.

In both earthquake and volcano views, select a dot or use **Inspect quake…** for overlapping events. The white ring follows that observation in 3D. Distance from the center is horizontal distance along the spherical Earth. Tap empty space to clear the selection. Moving the cut past a selected observation or switching off **Nearby** clears it too.

![Mobile volcano terrain with earthquake time, depth and distance from Kilauea](images/volcano-terrain-mobile.png)

## Regional surface detail

Select an earthquake and choose **Zoom to epicenter terrain**. The panel reports the nearest one-arc-minute ETOPO cell, including its coordinates. Elevation is in metres relative to EGM2008. The earthquake retains its catalog depth and position. Use **Layers → Terrain & seafloor** to switch regional detail off, inspect a coordinate or visit a preset.

The regional layer uses NOAA NCEI's [ETOPO 2022 ice-surface GeoTIFF](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/) at 60 arc seconds. The setup script verifies the source SHA-256 and the 2,880,000 samples shared with the global grid. It rounds 233,280,000 elevations to metres and divides the result into 288 compressed tiles. The browser verifies the tile list and each decoded tile against pinned hashes. The grid runs south to north. The camera loads nine tiles near its center, reusing six when crossing a single tile boundary. It releases them on zooming out.

**Zoom to epicenter terrain** turns on sourced relief and regional detail. The current relief scale and seafloor preference still apply. Cinematic rendering uses northwest hillshading to reveal slopes. Cloud cover and city lights fade as the camera descends. Scientific rendering uses unlit colors.

At close zoom, a browser worker builds a surface spanning about 9.84° in latitude and longitude. The browser replaces the corresponding global triangles once the local mesh is ready. The mesh follows the camera in steps of about 1.41°. Both layouts interpolate the verified one-arc-minute grid. The on-screen 1′ label describes the source grid.

| Layout | Local vertices | Angular spacing |
| --- | ---: | ---: |
| Desktop | 589 × 589 | 1.00′ |
| Mobile | 337 × 337 | 1.76′ |

The outer 14% along each edge blends into the original global triangles. The last strip at either pole retains the global surface. Marker anchors use the displayed triangles within the patch. The nearest source sample can differ from the interpolated display height. Earthquake depths, forecasting inputs and AI samples stay unchanged.

![A selected earthquake near Cobb on a mobile viewport at 1× relief](images/regional-event-mobile.png)

When inspecting a watch, the camera fits its perimeter above the phone sheet. The renderer uses the projected detail at the center of the screen to decide when to load the 1′ regional grid, even when the camera must pull back to keep the radius visible. Disabling regional detail still suppresses tile loading. The watch radius and distance measurements use spherical coordinates independently of terrain shading.

![A phone comparing overlapping watches over Sulawesi with regional terrain shading and a pinned location](images/watch-overlap-mobile.png)

The regional layer is a static reference even during historical replay. X-ray, cross-sections and spatial viewing use the global grid. Recording holds the terrain patch fixed and includes its source, bounds and spacing in the scene evidence. A full-globe figure temporarily restores the global triangles and overlay heights, then returns to the local view.

`node scripts/setup-regional-relief.mjs` restores the optional regional layer after the global grid is installed. The source and tiles together occupy approximately 751 MB of disk space. A failed download leaves the global view available. Data Saver disables automatic regional loading until explicitly requested.

## Global relief

Cinematic view shades the oceans from the pinned NOAA ETOPO 2022 grid. The shader uses depth and local slope to bring out shelves and trenches while leaving the globe surface and earthquake positions unchanged. The 8-bit depth texture is for display only. Measurements and terrain displacement use the signed elevation grid.

Scientific view removes this shading. Browsers with data saving enabled skip the automatic grid download. Opening Terrain & seafloor loads the grid on demand. If the grid is unavailable, fails its checksum or exceeds the GPU texture limit, the base Earth imagery remains available. Figure evidence distinguishes ocean shading from displaced terrain.

Layers → Terrain & seafloor loads a pinned NOAA ETOPO 2022 global elevation grid. Enable sourced relief, optionally expose below-datum terrain, and choose imagery or elevation colors. Height choices are 1×, 5×, 20× and 50×; X-ray and geological sections always use 1×. Presets locate the Himalaya, Tonga trench and Mid-Atlantic ridge. The point inspector reports both the nearest retained grid cell and the interpolated height at the requested coordinates.

## Source and restoration

The source is NOAA NCEI's ETOPO 2022 v1 **ice-surface / seafloor** 60-arc-second NetCDF grid, derived upstream from the 15-arc-second model. Heights are metres, positive upward from the EGM2008 geoid, with WGS84 geographic coordinates. Ice-covered land shows ice height, not sub-ice bedrock. Cite [NOAA NCEI, ETOPO 2022](https://doi.org/10.25921/fd45-gt74); see the [product page](https://www.ncei.noaa.gov/products/etopo-global-relief-model) and [user guide](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/docs/1.2%20ETOPO%202022%20User%20Guide.pdf).

`node scripts/setup-relief.mjs` restores the source and browser assets using native Node fetch, hashing and file APIs. The main setup script includes it. The specialized DAP2 parser checks grid dimensions, duplicate XDR array lengths, finite coordinates, regular spacing, valid heights and exact byte consumption. A missing or changed pinned source fails explicitly. No new runtime dependency is required.

The request retains source indices `4:9:10795` in latitude and `4:9:21595` in longitude: one central source cell from each 9×9 block. This is **point decimation, not a block mean**. The resulting 2,400×1,200 grid has 9-arc-minute spacing. Float32 source heights remain in the original DAP2 response; browser values are signed Int16 little-endian metres, rounded with a maximum 0.5 m quantization error. Retained source extrema are −10,445.2725 m and +7,678.3462 m, not the global unsampled extrema.

| Receipt | Value |
|---|---|
| First local reception | 2026-09-13T13:26:54.164Z |
| Original 11,549,078-byte DAP2 subset SHA-256 | `655f4b486080aa9983a28ae52a44d3f2f547224dcdcdaa6b439e5861b25a2e8b` |
| Source attributes SHA-256 | `719939e2f21687bbea552e898f3ce0bb7b9a5b25fb781507e2e4e4360f4b61da` |
| 5,760,000-byte display grid SHA-256 | `6466f4468cef8942e5bafd4ca1a1d0fb728b221e9bf857e86f6e06a994846a5c` |

The checked-in pin is `config/relief-source.json`; raw files live under ignored `data/geology/relief-source/`. Browser assets live under ignored `public/assets/`. Repeated setup validates the existing hashes and retains the first reception time. The dialog downloads the original subset, metadata and packed display grid. The browser validates its grid hash before use; the API verifies raw exports.

## Geometry and evidence

Bilinear interpolation wraps longitude. Polar caps converge to the mean of the last retained latitude ring; these means are not observations at the poles. Heights are placed radially on a sphere of radius 6,371,008.8 m. There is no EGM2008-to-WGS84-ellipsoid conversion. Below-datum values are flattened to zero unless exposed. Positive displayed land lifts surface overlays; ocean markers remain projected above the reference datum. True hypocenter coordinates and depths are unchanged.

The standard global mesh contains 525,825 vertices on desktop and 131,841 on mobile. Normals come from the displaced geometry; the decorative normal map is disabled. Cinematic relief adds a camera-following inspection light and moves decorative cloud/atmosphere shells outward to clear raised land. These are display choices, not solar or atmospheric measurements. Scientific mode remains unlit. The outer edge of each section's schematic crust face follows true-scale relief; its existing 35 km inner boundary is still schematic, not a measured local Moho.

Figures and recordings retain the source pin, actual and requested scales, below-datum setting, color mode, vertex count, lighting description and selected source sample. Changing relief settings ends a recording and preserves its original scene evidence. Static reference geometry may be viewed with historical catalogs, with its source date disclosed. The AI rejects a cutoff before source reception and withholds late responses after the user moves to an earlier cutoff.

At the Tonga query −22°, −174°, the nearest retained cell is −21.975°, −174.075°, rounded to −7,823 m; the interpolated value is approximately −8,399 m. The extra reported decimal places do not imply survey precision. Actual local Qwen and subscription-backed Astra explain these separate values, the geoid, point sampling and display-only exaggeration without issuing model actions.

## High-detail global displacement

**Layers → Terrain & seafloor → High detail** loads a 12,960,000-byte global grid on demand. The setup script averages each 6 × 6 block of metre-rounded ETOPO 2022 60″ cells and rounds the mean to metres. The resulting 3600 × 1800 grid covers the entire globe. The worker checks the regional manifest and the global grid SHA-256 before building the surface. If validation fails, standard relief stays available. Run `node scripts/setup-regional-relief.mjs` to upgrade an older asset installation.

| Display | Standard vertices | High-detail vertices | High-detail angular spacing |
| --- | ---: | ---: | ---: |
| Desktop | 525,825 | 2,100,225 | 10.55′ |
| Phone | 131,841 | 525,825 | 21.09′ |

Grid resolution and vertex spacing differ. The mesh samples the 6′ grid bilinearly. At close range, regional detail can replace a portion with a separate mesh from 1′ samples. The download is optional on both devices. The coordinate inspector, AI and global shading keep their 9′ reference. Figure metadata records the displacement source, both hashes, sampling method and mesh dimensions in `display.globalDisplacement`.

## Verification and limits

`node --test` covers parser rejection, interpolation, poles, longitude wrapping, source/display separation and historical evidence guards. `scripts/relief-check.mjs` checks eight fresh Chrome/WebKit layouts, actual GPU surface pixels, source-derived vertex radii, unchanged hypocenters, exact overlay restoration, section scale, scientific capture and downloaded source/figure hashes. Its measured frame-interval medians were 16–17 ms on this machine; this is not physical-phone performance evidence. `scripts/relief-ai-check.mjs` exercises both real brains and invalid/mixed API context rejection. `scripts/relief-integration-check.mjs` covers raised-terrain station picking, numerical section edges, recording scene changes and delayed AI cutoff behavior.

This static global grid can miss small islands, narrow trenches and individual peaks. It is not a local survey, tide model, crust-thickness model or stress input. Physical-device acceptance remains open. The existing Windows WebKit resize/compositing limitation also remains; fresh viewport checks do not establish real Safari rotation support.
