# SeismoSphere AI

### Observe the Earth. Explore the evidence. Test the hypothesis.

**A local-first, interactive 3D seismic research workspace by Blocpod.** SeismoSphere brings earthquake observations, geological reference layers, configurable forecasting hypotheses and AI-assisted analysis into a cinematic liquid-glass interface.

[Explore the features](#features-at-a-glance) · [Get started](#getting-started) · [Build status](docs/BUILD-STATUS.md) · [License](LICENSE)

## The workspace

![SeismoSphere desktop interface showing a cinematic 3D Earth, live earthquake catalog, model watches and replay timeline](docs/images/live-earth-desktop.png)

Use **Fly to… → Americas** and choose **In view** in the event panel. On a phone, open **Events** first. The list, count and deepest earthquake preview follow the surface markers inside the globe viewing area as you rotate or zoom. You can combine this with search, **Deep** or **M 4.5+**. The full filtered catalog stays on Earth and the model inputs stay unchanged.

Choose **Magnitude** to see the strongest visible events first. The app remembers your sort order on this device. Each launch starts with the full list. **In view** pauses in X-ray and scientific views, then resumes when you return to the cinematic surface.

**Deepest quake** shows the deepest earthquake over 300 km in your current catalog window and filters. On phones, open **Events**. Select the cutaway to rotate the full 3D terrain block or choose **Locate** to see the source in X-ray view. The orange marker shows the reported depth. The blue and violet surface, when available, is a USGS Slab2 model. The preview raises terrain 5× for visibility while keeping earthquake depth at 1×. Scientific mode uses true scale for both.

Select a blue arc or open **Layers → Inspect routes** to see the saved route, its source and the revision used for replay. **Show on Earth** brings the route into view. The [corridor guide](docs/ROUTE-NETWORK.md) explains the arrows and waypoint symbols. These paths are illustrative research hypotheses. The moving lights show waypoint order only.

Use **Fly to…** to center the Americas, a region or a tectonic plate while keeping the current time and filters. A gold rim identifies an earthquake cited by a visible model watch. Select the earthquake to see its linked targets. Overlapping watch areas fade in the cinematic view so their source earthquakes stay visible.

You can also type **Fly to the Americas** or **Focus on the Pacific Plate** in the command bar. Use **Show the deepest earthquake**, **Show the strongest earthquake** or **Show the latest earthquake** to inspect a matching observation in the filtered catalog. These controls run locally without an AI request.

### Follow a deep earthquake in 3D

Choose **Fly to… → Deep source tour**. Earth finds the newest earthquake deeper than 300 km in the filtered view with a visible model target. The camera moves through the crust to the earthquake’s origin, then follows the linked paths one at a time. Pause to inspect a target, or use the arrows to step through the tour. Reduced motion starts in manual mode.

| Follow the first of four model paths on desktop | Inspect the 389 km source on mobile |
| --- | --- |
| ![X-ray view north of Timor-Leste with the Ceram Sea target selected](docs/images/deep-source.png) | ![Depth ruler and illuminated probe over Slab2 contours in the reduced-motion view](docs/images/deep-source-mobile.png) |

The cyan trail follows the depth probe. Its length shows how far you have moved down the ruler. The slab contours come from a separate geological model.

To catch new observations while Live Earth is open, enable **Settings → Show new source earthquake notices on this device**. SeismoSphere checks the fresh USGS catalog for earthquakes deeper than your trigger depth and at or above your minimum magnitude. If several arrive together, choose one from the notice and select **Inspect depth** or **3D path tour**. The tour appears when a model path is available.

These in-app research notices skip startup history and replay. The paths illustrate experimental rules. Scores measure model agreement and do not give earthquake probabilities.

### Inspect a watch score on Earth

Open a Dutchsinse-style watch and choose **Inspect score**, or type **Show score** with a watch selected. Step through the additions and deductions. **Locate** places the original observation or reference sample on the globe. The mint line measures distance from the center. A dashed gold line shows the remaining distance to the boundary for a point inside the target.

For a frozen watch, the inspector checks the saved record and catalog snapshot before loading local observations. It shows a PB2002 sample only when its distance matches the archived value. The score describes how well the watch fits the experimental rules. It does not estimate earthquake probability.

![A 400 km watch over the Ceram Sea with its score and a measured PB2002 reference sample](docs/images/watch-score.png)

### Replay the reasoning in 3D

Select **Play explanation in 3D** or type **Explain**. The replay starts with the original earthquakes in time order. For a source deeper than 300 km, the camera turns to show the hypocenter at true depth. White ticks mark 100 km intervals, and the neighboring lines show USGS Slab2 model contours where available.

![Retained Fiji earthquake with its hypocenter, true-depth ruler and nearby Slab2 contours](docs/images/watch-depth-replay.png)

The model path appears at the analysis cutoff. The display steps through each rule, including deductions, and ends at the watch volume. Pause, drag the slider or use the arrows. On larger screens you can jump to a chapter by name. Scientific and reduced-motion views start paused.

![Fiji watch volume above the regional seafloor with two retained source earthquakes](docs/images/watch-volume-replay.png)

The close-up uses 1′ ETOPO terrain where available. Faint lines follow 500 m elevation intervals. Enable **Sound** before playback to hear each retained earthquake at its original depth relative to the camera. Depth sets the pitch of the synthesized tone. The animation uses illustrative timing.

Choose **Inspect score** to check individual observations or **Ask AI to explain** to open the copilot. Closing the replay restores the original globe. Saved watches require a verified catalog snapshot for playback.

### Has this configuration happened before?

Select a two-source geodesic midpoint watch and choose **Compare history**, or ask the question above. The two views use the same map scale. **Tilt 3D** changes both camera angles together. A and B mark the earlier and later earthquakes. The cyan circle shows the watch radius around each pair’s own midpoint.

![Fiji earthquake pairs on shaded seafloor maps, with the midpoint in cyan and the later source in amber](docs/images/historical-pairs.png)

**Play** steps through the historical window. Select **All pairs** to continue through the ranked matches. Mint markers identify a quake within the watch’s magnitude range. Lavender marks an example outside it. **Daily observations** gives the full daily counts and one example per active day. The replay leaves Live Earth and the forecast ledger unchanged.

The search compares each source’s magnitude and depth, the distance between sources and the time between them. It ranks up to 50 pairs before counting subsequent earthquakes. **Compare with source B** adds an amber circle around the later source and counts in-band observations there under the same radius and time limits. An earthquake inside both circles contributes to both counts. These are retrospective examples from the retained catalog. Coverage varies, and the counts cannot establish earthquake probabilities.

### What says we’re wrong?

Ask the question above or select **Case for & against**. The review compares supporting rules with objections, then spells out what would count as a miss. For geodesic midpoint watches, it separates earlier windows with matching earthquakes near the midpoint only, near the later source only, in both places, or in neither. A hit near both can involve separate events.

![Watch review showing the later source comparison, supporting rules, competing explanations and criteria for a miss](docs/images/watch-review.png)

The initial review runs locally using the retained evidence. **Ask local AI** and **Ask Astra 6.3** let the chosen reviewer pick the strongest listed objection. The app displays the original calculation and rejects unrecognized choices. The reviewer cannot issue a watch, rewrite its evidence or change the score.

At the bottom of the review, **Freeze this watch + controls** saves the reviewed watch with a uniform-area control and a recent-activity control. The inspector switches to the ledger ID and shows the saved window. A live window starts at issuance. A historical replay creates a hindcast, which stays out of prospective results. A later live refresh may show new drafts. Open **Forecast ledger** to revisit the original watch.

### Compare model paths on Earth

In **Model watches**, choose **Compare paths by source** and select an earthquake. The globe fits the source and its linked targets together. A numbered pin, colored path and score identify each target. Hover or focus a row to isolate its path. Select the pin or row to open the full reasoning.

The table shows which rules changed the ranking. Equal scores share a rank. **Fit all** reframes the group and replays its paths. The animation illustrates the model and has no physical time scale.

![Five modeled midpoint targets linked to one Fiji earthquake](docs/images/branch-comparison.png)

Select **3D path tour** to inspect the targets one at a time. For deep earthquakes in X-ray view, the tour starts with a descent from the epicenter to the recorded depth. Then it frames each model path and its target. Use the arrows to step between stops, drag the globe to pause, or choose **Fit all** to return to the comparison. Scientific and reduced-motion views offer manual steps.

![The tour isolates a Vanuatu midpoint path on the 3D globe](docs/images/branch-tour.png)

Open **Ask about these targets** to explain the ranking, challenge the lead, or ask a question such as “Why did #1 outrank #5?” The score breakdown uses the recorded rules. The assistant adds its interpretation. Choose **Local AI** to run on the host PC, **Astra · ChatGPT** to send the comparison to your signed-in ChatGPT account, or **Rule evidence** to skip AI. The choice applies only to this comparison.

![Astra explaining a five-target comparison with the recorded score differences](docs/images/branch-copilot.png)

### Tour the earthquakes on screen

Choose **Fly to… → Earthquake tour**. The camera visits up to six earthquakes from the current catalog and filters. Turn on **In view** first to explore one region. For a deep earthquake, the surface fades to reveal the hypocenter, a depth ruler and the available USGS Slab2 reference contours.

Use the arrows to step through stops, tap the event name to inspect the evidence, or press **Esc** to return to your starting view. [How the tour picks stops](docs/CAMERA-TRAVEL.md#earthquake-tour)

<img src="docs/images/quake-tour.png" width="320" alt="Earthquake tour on a narrow phone screen with a 601.7 km depth ruler beneath the Fiji region">

### Jump from the timeline to an earthquake

Choose a glowing marker above the timeline or open the calendar and select **Explore earthquake peaks**. Each time bin contributes its strongest earthquake. Switch to **Deep** to see the deepest event below 300 km in each bin. The timeline uses the loaded catalog before list filters. It shows fewer markers when space is tight. The picker lists every qualifying bin.

- **Locate** centers the globe on the event in the current frame.
- **At origin** opens the event time in the revised catalog, which can include later corrections.
- **As received** reconstructs the records available on this installation when it received the selected revision.

<img src="docs/images/peaks-mobile.png" width="300" alt="Timeline peaks ranked by magnitude with a terrain map of an Aleutian earthquake"> <img src="docs/images/peaks-replay-mobile.png" width="300" alt="X-ray replay showing a Vanuatu earthquake at 652.2 km and the return to live control">

### Replay a historical sequence

Open the timeline calendar and choose **Historical sequences**. Pick Tōhoku, Sumatra, Maule, Gorkha, Kaikōura or Türkiye–Syria. **Open on Earth** pauses seven days before the event date in UTC. **Play daily** advances through a ten-day window.

The chart counts earthquakes within 800 km of the regional center since playback began. Select the magnitude to inspect the strongest event so far, or the region name to recenter the globe. **Go live** returns to current observations.

The revised catalog includes later corrections. To see what this installation had received at each point in time, check **Only observations received by each cutoff**. This can produce an empty replay for dates before collection began. The watches use the current model and routes.

![Tōhoku replay on day eight with a regional activity chart and aftershock rings off Japan](docs/images/tohoku-sequence.png)

### Follow a watch from opening to expiry

Open the calendar on the timeline and choose **Explore watch windows**. Scrub up to ten days forward and select a region to see its sources, reasoning and footprint on Earth. The timeline keeps the observation cutoff fixed while you explore. Violet marks draft hypotheses and amber marks frozen watches.

In cinematic view, read the bright arc clockwise from north. Half a circle means half the time remains. On mobile, tap **Events** in future view to see closing times and return to live observations. These windows describe experimental model output and provide no earthquake warning.

![Future view showing watch countdowns, the 3D globe and the time slider](docs/images/watch-future.png)

### Explore local relief under moving light

Open **Explore 3D terrain** and select the sun below the compass. Lower **Altitude** to bring out shallow ridges, then choose **Orbit** to see how shadows change as the light circles the terrain. Use **Cutaway** to remove part of the block and its shadows. The light is illustrative. Elevations come from NOAA ETOPO 2022 and earthquake depths stay at true scale.

![Mount Rainier and the Cascades with adjustable lighting and 5× terrain height](docs/images/terrain-light.png)

### Compare a deep earthquake with a subducting plate

Select an earthquake, open **Explore 3D terrain** and switch on **Slab2**. Rotate the block or use **Sweep** to follow the gold edge where the cut crosses the modeled plate. Pick another earthquake to compare depths at its location. Where regional grids overlap, use the menu beneath the cut slider to choose a model.

![Kermadec Slab2 surface with uncertainty bounds and a deep earthquake south of Fiji](docs/images/terrain-slab.png)

**±1 SD** draws the upper and lower modeled depth bounds in ice blue. The readout compares depths vertically at the same coordinates. This is a model comparison, not evidence that the slab caused the earthquake. Missing grid cells remain open. Use **Slab surfaces** for overturned branches.

### Check for increases in live activity

Choose the pulse icon next to **Live events**. On a phone, open **Events** first. Compare consecutive 1-, 6- or 24-hour windows, or switch to **M4.5+** for a list of the latest larger earthquakes. Your interval is saved on this device.

A cell appears when its latest count reaches five or more earthquakes and at least twice its previous count. These 2° cells use the live USGS catalog before display filters. Boundaries can split nearby events, and changes in catalog coverage can affect the counts. This is a way to find groups worth inspecting. It does not establish a seismic swarm or predict an earthquake.

![Live activity panel showing two consecutive windows and the counts for each geographic cell](docs/images/activity.png)

Choose **3D replay** to compare the two windows on terrain. Blue marks the earlier window and amber the later one. Switch **By time** to **By depth** or scrub the magnitude chart. **Save JSON** preserves the exact events, grid location, window boundaries, rule and feed timestamps used in this view.

![Southern California earthquakes from two consecutive windows on 3D terrain](docs/images/activity-terrain.png)

While the app is open, the badge counts new M4.5+ events and newly qualifying cells. Each notice needs a new observation that occurred within the last 15 minutes during live monitoring. Opening the panel clears the count. Replay, stale feeds and imported catalogs disable monitoring. The initial load, reconnect after a failed check and interval changes establish a baseline without announcing historical events.

### Explore earthquake clusters in 3D

Open **Events → 3D clusters** and choose a group. Sort by event count, change in daily rate or maximum magnitude. **Focus** brings the central group closer. Select an earthquake to see its depth relative to zero, or use **Cutaway** to inspect a section. Drag across the magnitude chart to jump to the nearest origin time. **Replay** steps through distinct times at equal intervals. The chart preserves actual UTC spacing.

![Northern California cluster on 3D terrain with elevation contours, depth scale and magnitude timeline](docs/images/cluster-terrain.png)

The analysis keeps up to 20 of the busiest 2° bins with at least five earthquakes from one catalog, before the live list filters. The two diamonds mark mean locations and depths for the first and second halves of the full window. Their separation does not establish a moving rupture. **Save JSON** exports the full group and its analysis identifiers even when the cutaway shows fewer events.

### Reading the rings

Hover over an earthquake on **Live Earth**, or hold a finger on its marker. A small card shows the place, magnitude, depth and UTC time while the camera stays put. Release to dismiss it after a few seconds. Tap once to inspect the event. You can also select the outer band of a large, distinct marker.

The larger rings tilt toward the horizon as Earth turns. Their centers remain at the catalog coordinates. Ring sizes are visual symbols and carry no measurement of shaking distance or rupture area.

**Layers → Enhanced rings** gives isolated earthquakes a brighter double rim. As you rotate or zoom, nearby markers share the available space. Turn it off to restore the compact symbols. The setting is saved on this device. Screen recordings follow the displayed view. Scientific views and exported still figures retain the standard symbols.

On desktop, hover over a live event or focus its row with the keyboard. A north-up globe centers the epicenter and shows its magnitude, depth and UTC time. A matching reticle appears on the main globe when the event is in view. Press **Esc** to dismiss the preview.

On desktop or mobile, open **Fly to…** and choose **Strongest**, **Deepest** or **Newest**. Each shortcut uses the current filters and time cutoff across both hemispheres. Violet brackets mark earthquakes deeper than 300 km in the cinematic surface view.

On the cinematic globe, select a magnitude label to open its earthquake. The app gives priority to the strongest visible M4+ events, fitting up to five labels on desktop and three on compact screens. **Layers → Magnitude labels** saves your preference on this device. Labels are interactive controls and stay out of exported figures and videos.

When several epicenters project onto the same area, the outer rings of smaller events soften. Tap a cyan count to isolate that group on Earth. Choose an event from the newest-first list to move the white reticle. **Inspect** opens its catalog record. **Back** restores the previous camera view.

**Group replay** starts with the oldest earthquake and advances one origin time per step. Events with the same timestamp appear together. The bars show relative magnitude and follow the current color key. Their spacing represents event order. The animated rings highlight observations and have no wave-speed or damage meaning. Drag the slider to scrub, or choose **All** to restore the full group. The main catalog clock runs independently.

**3D replay** opens the terrain cutaway with the same event and replay time. Select a different earthquake in the cutaway to highlight it on the globe when you return. **Save JSON** exports the full group as it was when the cutaway opened.

![A California earthquake group in mid-replay, with the selected event on the globe and a local magnitude chart](docs/images/group-time.png)

**Layers → Overlap counts** controls these badges. They describe six or more earthquake markers close together on screen. Counts depend on the camera, screen size and live filters. Each earthquake keeps its catalog position. The research groups under **3D clusters** use geographic bins and a separate time window.

![Earth over the Americas with overlap counts, magnitude labels and volcano markers](docs/images/overlap-americas.png)

[See the Americas view on a phone](docs/images/americas-rings-mobile.png)

The surface view colors events by magnitude. Cyan marks values below M4, yellow starts at M4, orange at M5 and red at M6. The bands use the catalog value before rounding. Choose **Layers → Color by depth** to save a depth palette on this device. Scientific, X-ray and section views always use depth colors.

Newly observed earthquakes pulse once in live view. Replay pulses follow the selected replay clock. These animations mark catalog arrivals. Ring sizes vary with magnitude, zoom and nearby markers. Reduced motion and Scientific mode suppress the pulses.

The event browser opens with the newest observations first. Sort by magnitude, depth or priority and jump to any range of 100 results. Every page shares the same globe. Selecting a marker reveals the matching row.

When several markers overlap, tap or click the cluster. The nearest marker opens first. Use **Near original pick** to switch between observations by magnitude, depth, UTC time and catalog ID. The list follows screen distance from your original tap. It does not imply a geological relationship. Zooming in separates nearby events, and switching between surface events keeps your close-up view.

### Expand Earth

![Expanded Earth centered on the Americas with earthquake rings, volcano reports, watch volumes and the UTC replay timeline](docs/images/expanded-americas.png)

Select the expand icon beside Settings to give the globe the full workspace. The timeline and layer controls stay available. Press **Esc** or tap the restore icon to return.

Under **Layers**, turn on **Timeline sunlight** to follow day and night at the displayed UTC time using [NOAA’s approximate solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). **Orbital twilight** is the default. It moves the light with the camera so the day–night boundary stays in view as you rotate. For fixed studio lighting, turn both options off. The app remembers your lighting choice on this device. Cloud shadows, city lights, atmospheric glow and ocean reflections share the selected light direction. The terrain shading follows mountain ridges and seafloor slopes. As you orbit, cloud banks move against the terrain and break up the golden light along the horizon. Clouds and city lights use static imagery. The star field is illustrative. Toggle **Clouds** to reveal the surface, or choose **Scientific** for an unlit view.

**Layers → Adaptive motion** keeps Earth at full resolution and temporarily lightens panel shadows when rotation or zoom falls behind. Turn it off to hold the same glass styling throughout a move. The app remembers your choice. While Layers is open, the readout shows rendered frames per second, buffer size, triangles and draw calls. Idle views intentionally redraw less often.

On supported desktops, **Layers → 8K Earth** switches the night lights and clouds between 4096 and 8192 pixels wide. The day map stays at 8192 pixels. The app remembers the setting. The optional [Solar System Scope textures](https://www.solarsystemscope.com/textures/) install with `npm run setup`. For an existing installation, `node scripts/setup-orbital.mjs` downloads just these two maps and checks their SHA-256 digests.

### Watch sunrise or sunset from orbit

Choose **Fly to… → Sunrise** or **Sunset**, or type **Show sunrise** in the Copilot bar. The camera crosses the edge of Earth's shadow at the displayed UTC time. To see the same lighting over a historical catalog, set the replay time first. The flyby pauses playback and keeps the current earthquake filters. Drag to interrupt it, or enable reduced motion to go straight to the final view.

![A low Sun emerging over Earth's edge, with lights across Asia and the earthquake catalog still visible](docs/images/orbital-sunrise.png)

The camera moves while the timeline stays put. The disc follows the approximate solar direction. Watch for sunlit cloud tops above the shadow line and warm light beneath low clouds over cities. The lighting uses static imagery and does not show current weather. **Layers → Orbital twilight** returns to camera-relative lighting. **Scientific** hides the cinematic effects.

### Follow an earthquake to its model targets

Choose an earthquake with a gold rim and open **Linked model targets**. **Trace top path** frames the earthquake, modeled route and target together. Choose another target to compare branches while keeping the earthquake selected. **Inspect target** opens the watch with its retained evidence, rule scores and objections.

![A deep Philippine earthquake and a selected midpoint target on the X-ray globe](docs/images/linked-target.png)

In cinematic mode, midpoint paths light up from both ends toward the halfway point. Directional paths follow the stored waypoints in order. This animation illustrates the model logic. Its duration has no geophysical meaning. Scientific and reduced-motion modes show the complete path immediately.

### Inspect the D-SPF field

Open **Layers → Explore D-SPF** or use the map above **Model watches**. Tap a location, enter coordinates, or move the cursor with the arrow keys. Hold Shift for ten-degree steps. The inspector shows the raw sum, the display value capped at one, and the drafts that contribute most. Select a draft to review its evidence.

![Pacific-centered D-SPF map with the intensity at a sampled point and ranked draft contributions](docs/images/field-explorer.png)

### Compare the field over time

In **Explore D-SPF**, choose **24h**, **72h**, **7d** or **30d**. Orange marks a rise in model intensity and cyan marks a fall. Select **Largest rise** or **Largest fall** to jump to the strongest change among the two runs’ draft centers. Sample any other location to check its earlier and current values. **Show on Earth** pins the difference on the globe. Select the pin and choose **Open earlier replay** to examine the earlier catalog at the same location.

![A 24-hour D-SPF comparison centered on the Pacific with both intensity values for a location in South America](docs/images/field-change.png)

The app subtracts the earlier capped intensity from the current capped intensity. Both runs use the same model settings and watch filter. Strict replay uses observations and route revisions available at the earlier cutoff. Revised replay can use later catalog corrections. Missing coverage, route edits and changes in draft ranking can all affect this score. It has no physical pressure units and gives no earthquake probability. The moving contour highlights are decorative and stop in scientific or reduced motion mode.

**Show on Earth** centers the globe and pins the sampled value. Select the pin to reopen that location. The number updates with the draft set, including changes to the time and watch filters.

The default **Standing waves** style varies brightness over six seconds. The bands stay in place. **Intensity** and **Contours** are static. Scientific view uses contours, and reduced motion replaces waves with contours. The field is a visual summary of the model. It has no physical pressure units and provides no earthquake probability or travel time.

### Trace seismic rays through Earth

Select an earthquake and choose **Trace seismic rays in 3D**. Rotate the cutaway, scrub from the catalog origin to the modeled arrival, or isolate a branch to see how deep it travels. Try a receiver 70° away, then switch to 147° to explore paths through the core. Open the [phase guide](docs/PHASE-ANALYSIS.md) for station comparisons and exports.

![A modeled PKIKP ray from a deep Fiji earthquake crossing the inner core](docs/images/ray-section.png)

The animation uses a spherical reference model. Its arrival times are theoretical. A recording is needed to investigate whether a station detected a phase.

### Follow a source in 3D

Under **Contributing drafts**, choose **3D pulse** beside a cited earthquake. X-ray opens at true depth. The violet shell expands from the recorded hypocenter. The dashed line ends at the draft center on the reference sphere. The mint ring marks where the shell intersects that sphere.

Pause, drag the slider or replay the six-second illustration. The readout compares the shell radius with the full straight-line distance. The animation does not estimate travel time, shaking extent or a physical pressure front. Reduced motion starts at the endpoint. Scientific and future views omit the pulse.

![Source shell and the straight line from a recorded earthquake to its model target](docs/images/source-pulse.png)

[Phone view of the source pulse](docs/images/source-pulse-mobile.png)

Figures retain the source record, draft key, cutoff and distances. Video evidence includes the shell radius for each submitted frame. Changing the analysis cutoff or removing the draft closes the illustration.

### Inspect a model watch

![A selected model watch on Earth with the matching north-up seafloor map and numbered source earthquakes](docs/images/model-watch-inspection.png)

Each watch card shows a north-up local map. In cinematic view, hover over a card or focus it with the keyboard to isolate its target and path on Earth. Select the card to fly to the target. The amber circle marks the scoring radius, and the cyan line follows the saved model path. The map uses the same global ETOPO relief grid as the globe when available.

For coordinate-only targets, the list adds an approximate [Flinn–Engdahl region](https://www.usgs.gov/programs/earthquake-hazards/science/flinn-engdahl-regions) at the center. This geographic index uses one-degree boundaries. Consult the center coordinates and radius for the actual footprint. Names have no effect on routing, scoring, or frozen records.

Select a watch to inspect its target radius, magnitude range, UTC window and source earthquakes. The amber disk marks the target. Cyan rings on Earth mark the original epicenters even if the live catalog has since changed. The diagram numbers the inputs in time order and shows distances measured from the target center.

* Choose a numbered earthquake to inspect the retained observation. **View target** returns to the watch.
* Tap a line on Earth or choose **Trace path** to frame its full route. The label shows the sum of the great-circle distances between saved waypoints. A midpoint watch draws inward from both ends. Directional watches follow their recorded order. Height and timing illustrate the model.
* **Layers → Path arrows** switches the arrows and waypoint marks on or off. Reduced motion retains fixed arrows. Scientific mode uses plain lines.
* Tap the map to measure a location and mark it on Earth. Open **Check a location against this radius** for the bearing, to enter exact coordinates, or to choose **Use globe center**. The mint line measures the shortest surface distance from the watch center. **View target** clears the measurement.
* **Fly path** follows the stored model route. Scrub by surface distance, step through stops or change camera speed. For a saved corridor, choose **Layers → Inspect routes → Fly this corridor**. See the [camera guide](docs/CAMERA-TRAVEL.md).
* **Replay source sequence** visits the source times in chronological order and returns to the original analysis cutoff. The background catalog may contain later revisions. Freezing is disabled during this replay.

When a saved path crosses the target center, the raised oval follows that path. Its long and short radii are fixed at 55% and 25% of the watch radius for legibility. The oval conveys orientation only. It has no calibrated confidence level. Scientific mode hides the raised oval, and reduced motion keeps it still. The full circle determines spatial scoring. The match score measures how closely the inputs fit the model rules and does not estimate earthquake probability.

### Compare overlapping watches

![Two overlapping model watches over Indonesia with a fixed measurement point, target radius and regional seafloor relief](docs/images/watch-overlap.png)

Tap an amber area on the globe, select an earthquake, or measure a location on a watch map. With **Watch volumes** enabled, the inspector lists other visible watches covering that point in order of distance to their centers. Switch watches to keep the same coordinates pinned while Earth frames the new target. The solid mint arc runs from the center to the pin. For an interior point, the dashed amber line continues to the boundary.

**Spatial overlap alone does not establish a hit.** A watch can contain the epicenter of an earlier earthquake or an event outside its magnitude range. Use the forecast ledger to review scored outcomes.

### Compare a watch with its controls

Open **Forecast ledger** or tap **Watches → Results** on a phone. Choose historical or prospective results, select a watch and press **Compare in 3D**. Switch among **DS**, **Recent-rate** and **Null** to visit each saved target at the same window end.

![A frozen 400 km watch over New Zealand with the surface distance from its center to a retained M4.6 epicenter](docs/images/matched-watches.png)

The white line measures the shortest surface distance from the target center to the assigned epicenter. A miss has no assigned event. The background shows the revised catalog at the window end. **Go live** returns to current observations.

Each comparison uses the same source snapshot, forecast window, radius and magnitude limits. The full-hit percentage counts only complete sets with three definite assessments. Partial hits stay in the denominator. The assessment selector switches between original and latest results. Historical tests may have overlapping windows and do not establish prospective skill.

### Replay a saved assessment

In **Forecast ledger**, choose **Result history → Inspect resolved watch on Earth**. The globe frames the saved perimeter and any assigned event together. Teal indicates a hit, amber a partial hit and rose a miss. The inward light marks the result and has no physical meaning. **Frozen watch & evidence** lists the saved timestamps, identifiers and measurements. **Replay result** runs the transition again. Scientific and reduced-motion views refocus without the light effect.

![A partial hit near the Philippines with its 400 km watch perimeter, assigned epicenter and 289.6 km separation visible above the phone controls](docs/images/retained-result-mobile.png)

### Explore slab depth uncertainty

Open **Layers → Slab surfaces**, select a region and choose **Explore 3D uncertainty**. Drag to rotate the model, use **Scan** to move the cut north, or adjust **Slice** and **Probe** manually. The gold face spans the modeled depth plus or minus one standard deviation. Contours follow signed depth every 100 km. **Inspect** opens the selected grid node and **Save slice** downloads the samples with their source hash.

![Kermadec Slab2 cutaway with a probe at 296.4 km and a modeled depth uncertainty of 26.8 km](docs/images/slab-volume.png)

The range describes uncertainty in modeled depth. Slab thickness is a separate field. [Source and interpretation](docs/SLAB-SURFACES.md)

### Explore an overturned slab

Choose **Layers → Slab surfaces → Solomon Islands → Explore 3D fold**. Press **Scan** to follow the gold line through 192 depth rows, then tap the model to see depth, dip and strike. **Save row** exports the selected contour and its source information. Izu-Bonin, Kermadec and Manila also include this view.

![Solomon Islands slab with the gold scan line at 397 km and contours every 50 km](docs/images/slab-fold.png)

The [fold display](docs/SLAB-SURFACES.md#overturned-branches) interpolates between nearby published nodes. Turn on **Interpolate fold on globe** to see the same geometry in context. Earthquake measurements use the regular grid only.

### Compare an earthquake with the slab

Select an earthquake and choose **Compare with Slab2** below its cross-section. When two regional grids cover the epicenter, choose which one to inspect. **Vertical offset** compares depths at the same coordinates. **Nearest surface** measures the shortest straight line from the hypocenter to a triangle on the chosen regional surface. These can differ substantially where the slab dips steeply.

![Mobile Kermadec view showing a 49.6 km straight-line distance from a catalog earthquake to the nearest point on the regional slab model](docs/images/quake-slab-mobile.png)

The red ring follows the catalog location. The cyan marker follows the chosen measurement. **Save slice** includes both calculations, the event revision and the grid hash. Distance alone cannot establish that the earthquake occurred on the slab.

### Look beneath a mapped fault

Open **Faults**, check **Search only traces with a 3D projection**, and search for **Mount Diablo Thrust**. Select the trace, then **Inspect 3D projection**. Rotate the block to see the dip, drag the cut face through the terrain, or pick a nearby earthquake to measure its distance to the full model.

![Mount Diablo Thrust projected between 8 and 16 km depth beneath ETOPO terrain, with nearby catalog earthquakes](docs/images/fault-projection.png)

The white line places the mapped trace at zero elevation. The gold-to-coral panels show an illustrative projection derived from GEM attributes. They cannot establish which fault caused an earthquake. Adapted from GEM, Styron and Pagani (2020), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [geometry and limits](docs/MAPPED-FAULTS.md#local-3d-projections).

### Enter the mantle

Select an earthquake and choose **Fly to hypocenter · 1×**. The camera points at the catalog location. The upper-left readout gives your camera depth. The pink label gives the earthquake depth. The vertical ruler has 10 km divisions, and the dashed rings mark 25, 50 and 100 km in the tangent plane at the hypocenter.

![True-depth view of an earthquake south of Fiji with a vertical ruler, distance rings and published Slab2 contours](docs/images/mantle-flight.png)

Open **Layers → Enter mantle** or type **Enter the mantle** to start under the center of Earth’s current view when no earthquake is selected. For a specific location, use **Layers → Lithosphere → Enter mantle at coordinates**. Drag to look around, use **±50 km** to travel, or tap a pink earthquake. With the camera focused, the arrow keys turn and **W** and **S** move. **Esc** returns to the main globe.

The camera uses true depth regardless of the main globe’s exaggeration setting. The three boundary readings come from the displayed [LITHO1.0](https://igppweb.ucsd.edu/~gabi/litho1.0.html) facets beneath the camera. Violet lines trace [USGS Slab2](https://doi.org/10.1126/science.aat4723) depth contours. The view freezes the filtered catalog at entry. **Model, snapshot & export** saves the camera position, source references, intersected faces and nodes, and catalog records as JSON.

### Explore the terrain around an epicenter

Select an earthquake and choose **Explore 3D terrain**. Drag to turn the landscape, then move the slider or press **Sweep** to reveal nearby earthquakes from north to south. The orange ring marks the selected earthquake. Switch to **5×** or **10×** to bring out ridges and trenches while keeping earthquake depths at their reported scale.

![A 320 km view of Southern California with raised terrain and 84 nearby earthquakes colored by depth](docs/images/local-terrain.png)

For a USGS event, choose **Location errors** to inspect horizontal and vertical uncertainty. If the source supplies a complete ellipsoid, choose **Zoom to source** and rotate it around the hypocenter. The [source and display notes](docs/RELIEF.md#earthquake-location-uncertainty) explain the measurements and replay limits.

![Mobile terrain view showing the reported location uncertainty around the 2015 Illapel earthquake in Chile](docs/images/origin-uncertainty-mobile.png)

Choose **Crust** to see modeled layers along the cut faces. Tap the terrain or move **Probe** to inspect a column. The orange line marks the Moho, the boundary between crust and mantle. Expand **CRUST1.0** to see each layer's depth range. Run **Sweep** through the landscape to compare columns with nearby earthquakes.

![CRUST1.0 cutaway near The Geysers, California, showing a probe at the crust–mantle boundary and earthquake catalog depths](docs/images/terrain-crust.png)

The [CRUST1.0 model](https://igppweb.ucsd.edu/~gabi/crust1.html) uses one-degree cells. The steps between cells show changes in those averages. Use **1× true** to compare the terrain with model boundaries. Controls for terrain height leave earthquake and crust depths at their original scale.

Choose **Zoom to epicenter terrain** in the earthquake panel to see local ridges, coastal shelves and trenches. The nearest [NOAA ETOPO 2022](https://doi.org/10.25921/fd45-gt74) cell gives the surface elevation at one-arc-minute resolution. With regional detail enabled, the globe builds a local 3D surface around the epicenter. **Layers → Terrain & seafloor** lets you expose the seafloor, adjust the relief scale or visit a preset. Choose **High detail** to load a six-arc-minute global elevation grid and roughly four times as many mesh vertices. The standard view and AI readings retain the nine-arc-minute grid. [Terrain sources and limits](docs/RELIEF.md)

![Northern California terrain and a selected earthquake near Cobb on the regional globe](docs/images/regional-terrain.png)

![Himalayan ridges and valleys on the regional globe with 20× vertical exaggeration](docs/images/himalaya-relief.png)

### Inspect a volcano in 3D

Open **Layers** and select a location in **Volcano activity**, **Global volcano reports**, or **Volcanoes**. Choose **Explore 3D terrain** to see the surrounding land and seafloor. Tap an earthquake dot or choose **Inspect quake…** to read its magnitude, depth, UTC time, catalog ID, and distance from the volcano. The triangle follows the sampled surface as you adjust the terrain height.

![Kilauea terrain with a nearby earthquake selected, a dated USGS ground alert and a separate aviation code](docs/images/volcano-terrain.png)

The image shows a saved observation. Check the date on the source before interpreting it. Nearby earthquakes alone do not establish a volcanic cause.

### Compare volcano reports on 3D terrain

Open **Live events → Volcanoes**, or tap a volcano with multiple reports on the globe. Search by name or Smithsonian Global Volcanism Program (GVP) number. The directory follows the enabled layers, filters and replay time. Records link only when they share a GVP number.

![Kilauea in 3D with a USGS ground alert, aviation code and older Smithsonian weekly report](docs/images/volcano-directory.png)

Choose a report to center the terrain on its own coordinates. Drag to orbit, pinch or scroll to zoom, and use **Reset** to return home. Keyboard controls include the arrow keys, **+**, **−** and **Home**. Choose **Source details** for the underlying record or **Locate on Earth** to fly to the marker.

Tap an epicenter on the terrain or choose it from the list. **3D depths** opens the same 104 km square with the earthquake selected at its reported depth. **Cut to quake** turns the camera toward the selected origin and removes the terrain in front of it. **Full block** restores the surrounding terrain. If the event already lies along the front edge, **Face quake** centers it.

**Replay** steps through nearby earthquakes by catalog time. Moving the cut preserves the time you reached. Use **All** to restore all observations in the cut. The volcano report stays fixed. Nearby earthquakes alone cannot establish a volcanic cause.

![Kīlauea terrain with the selected earthquake at catalog depth and a timeline for nearby earthquakes](docs/images/volcano-depths.png)

The 104 km view uses NOAA ETOPO 2022 land and seafloor elevations, 3× vertical exaggeration and 500 m contours. Shading uses a fixed light direction. The grid can smooth sharp features. A pulse highlights elevated USGS status or a recently dated report after a fresh check. It carries no measurement of eruption intensity. Check the individual report dates, which can be much older than the feed check.

### Track NASA volcano events

Open **Layers → NASA volcano events** to search [NASA EONET](https://eonet.gsfc.nasa.gov/docs/v3) by volcano, country or event ID. Violet triangles show the latest dated locations in each open event. The default window covers 30 days. Switch to **All open events** to see older points. An open event can be years old. Only points dated within nine days pulse after a fresh check.

Choose **Explore 3D terrain → Replay** to watch nearby earthquakes appear in catalog order. The violet ring follows the current earthquake time. Drag the time slider to step through observations or choose **All** to restore every point inside the cut. The control appears when at least two distinct earthquake times are visible. Playback uses equal steps and keeps the volcano report fixed.

![3D terrain near Karangtang with a ring around the first of two catalog earthquakes](docs/images/volcano-quake-replay.png)

[NASA snapshot retention, animation and replay limits](docs/VOLCANO-ACTIVITY.md#nasa-eonet)

### Replay volcano activity

Open **Live events → Volcanoes**, choose a site and select **Activity history**. Filter by **Status changes**, **Weekly reports** or **NASA locations**. Expand a record and choose **Replay on Earth** to see what was available when this installation received it. With two or more mapped observations, drag the colored timeline to a report or press **Play** to step through them from oldest to newest.

![Kilauea replay showing a saved ground alert and a separate aviation color on the globe](docs/images/volcano-replay.png)

Choose **3D depths** to open the 104 km square outlined on Earth. The local terrain view keeps the earthquake cutoff at the selected receipt. An older NASA location can appear in a later receipt. The two dates are shown separately.

**Ask about this replay** lets you question the selected record with local AI or Astra through ChatGPT. Choose **Recorded facts** to inspect the archive without running a model. SeismoSphere applies the same time window, search and magnitude or depth filters as the globe. Each answer includes the source date, receipt time and matching earthquake count where available.

Choose **View strongest in 3D** to fly to the largest matching earthquake. The cyan guide measures horizontal separation from the volcano. Amber shows catalog depth. The terrain height control leaves both measurements unchanged. Nearby earthquakes alone cannot establish a volcanic cause.

![Kīlauea replay in the terrain inspector with separate horizontal and depth measurements](docs/images/kilauea-replay-depth.png)

| Archived NASA location | Terrain at the same earthquake cutoff |
| --- | --- |
| ![Karangtang volcano on the replay timeline with a violet NASA marker and the terrain outline](docs/images/nasa-volcano-replay.png) | ![Karangtang in the 104 km terrain viewer with the point date and receipt time](docs/images/nasa-volcano-terrain.png) |

The replay shows observations in sequence. The time between frames does not represent the time between reports. [How the replay handles dates and gaps](docs/VOLCANO-ACTIVITY.md)

### Follow an earthquake below the surface

![Depth shell highlighting the 455–655 km band across the Pacific in X-ray](docs/images/depth-shell.png)

[View the depth shell on a phone-sized display](docs/images/depth-shell-mobile.png)

Open **Layers → Depth shell** to sweep the visible catalog in X-ray. The blue grid marks the chosen depth. The histogram shows event counts on a logarithmic scale. Drag the slider, then choose a range from ±5 to ±100 km. Events outside that band fade. Lines join matching events deeper than 300 km to the reference surface.

**Next** visits matching events in descending magnitude. **Explore this depth on Earth** centers the band on the selected event, rounded to the nearest kilometer. Depth exaggeration changes the display only. The count uses original catalog depths, including when the shell reaches the core limit and disappears.

### From an epicenter to a 3D cross-section

Select an event and open **Cross-section**. The chart spans 800 km on either side of the epicenter and defaults to visible catalog events within 100 km of the centerline. Choose **W–E** or **S–N** to turn the profile. For shallow events, switch between the upper 80 km and full depth. A neighboring dot or its entry in the list opens that observation.

Choose **Rotate profile on Earth** to aim the section. Tap the globe to point the amber arrow from the epicenter toward a feature, or adjust **Direction** in one-degree steps clockwise from north. **Width ±** sets how far to each side the section includes earthquakes, from 10 to 500 km. The count above the controls includes the full depth range. **Fit area** recenters the guide. Choose **Hide profile guide** to resume picking events.

![An oblique cross-section through a deep Fiji earthquake with a 35° bearing and an 80 km half-width](docs/images/oblique-preview.png)

The shaded terrain strip uses the local ETOPO grid with exaggerated relief. The depth chart below uses a separate linear axis. Colored bands show CRUST1.0 columns from one-degree cells, sampled every 50 km. The center readout gives the model depth of the crust–mantle boundary. These static references remain separate from the catalog and forecast models.

Choose **Open 3D cutaway** to fly to that corridor at true depth. **Whole Earth** pulls back, **Fit profile** returns to the corridor, and **Configure** changes the geometry or removed side. The background rock shading is illustrative. The projected ruler and depth ticks follow the selected deep event.

![Fitted 3D profile showing the Fiji event, a projected depth ruler, and Slab2 contour segments](docs/images/event-profile.png)

![True-depth cutaway centered on a 601.7 km deep earthquake south of Fiji](docs/images/earthquake-cutaway.png)

Choose **Deep** in the events list and select an earthquake. The X-ray view connects the epicenter on the surface to the earthquake’s recorded depth. Switch between west–east and south–north profiles to explore nearby events and USGS Slab2 reference contours.

The camera settles before a cursor travels from the surface to the recorded hypocenter. **Replay depth** repeats the inspection. The white tick stays at the catalog depth even when you exaggerate the vertical scale. The cursor illustrates the distance below the surface. Its speed has no physical meaning. Scientific mode and reduced motion show the endpoint immediately.

Drag **Depth probe** to explore the line between the surface and a deep earthquake. Arrow keys move 1 km at a time. Hold Shift for 10 km steps. The globe projects each tick in 3D, so the spacing changes with perspective. The event stays at its reported depth. If exaggeration would push it beyond the display limit, return to **1×** to resume probing.

Choose **Locate mantle boundaries** to move the probe to the depth of a mantle lid or asthenosphere boundary at the nearest LITHO1.0 node. The node link opens the model values and export controls. Check its distance from the epicenter before interpreting the comparison. These depths describe the model node and can differ from conditions at the earthquake.

[View the desktop depth probe and its model references](docs/images/depth-probe.png) ·
[View the depth ruler on a phone-sized display](docs/images/deep-descent-mobile.png)

**Open 3D cutaway** projects the same 1,600 km corridor at true depth, including filtered events within 100 km of either side. The illuminated layers are schematic. Their colors carry no temperature measurements. **Scientific** uses flat colors. **Exit cutaway** returns to the selected earthquake and restores your depth scale.

## Features at a glance

| Capability | What you can do |
| --- | --- |
| **Interactive 3D Earth** | Explore continental shelves and trenches shaded from NOAA ETOPO 2022. Pink lines mark boundaries tagged as subduction in PB2002. Blue lines trace the remaining plate boundaries. Animated model paths follow configured routes or converge on a midpoint. The animation illustrates a hypothesis and carries no measured speed. Scientific view removes the motion and cinematic lighting. |
| **Activity timeline** | Press Play to revisit the last 72 hours. Tap the UTC clock for the calendar, frame controls, and playback speed. Hover or scrub to see each loaded interval’s earthquake count and largest magnitude. Bar heights use square-root scaling. |
| **Arrival rings** | In cinematic surface view, new earthquake markers pulse in sequence. Up to 48 of the largest arrivals in each frame also get curved rings around their epicenters. These are visual cues only. Ring size and timing do not represent a physical wavefront. Scientific and reduced-motion modes keep the markers static. |
| **UTC replay** | Choose a historical cutoff and step through 1, 3, 6, 12, or 24 hours at a time. Revised replay uses the current catalog. Strict replay uses only observations received by the selected time and may have gaps before local recording began. Go live restores your previous event window. |
| **Volcano history** | Compare USGS ground alerts and aviation codes, Smithsonian weekly reports and NASA locations. Download the original sources or replay Earth and nearby earthquake depths at the time of each receipt. |
| **Live catalog and replay** | Filter earthquakes by region, magnitude and depth. Select an event to replay the revised catalog at its origin time or the locally recorded catalog when its revision arrived. Scrub from either point on desktop or mobile. Moving into the future shows active drafts and frozen prospective DS watches within their saved windows. |
| **Play & test watches** | Choose a historical cutoff in Research with a full 7–10 day window in the past. In Model watches, select **Play & test watches**. The starting targets stay fixed as observations advance every six hours of replay time. At close, select a hit or partial hit to inspect its earthquake. Muted paths indicate a miss or ambiguous coverage. Rewind to hide results. This temporary test leaves the ledger and prospective scores unchanged. |
| **Geological inspection** | Examine slab surfaces, mapped faults, cratons, terrain and true-depth hemisphere or radial cutaways. |
| **Configurable route engine** | Edit directed waypoints and connections, record provenance, preview paths and retain immutable route revisions. |
| **Auditable model watches** | Replay source earthquakes in order, inspect the target and its counterevidence, then freeze a hypothesis and compare its outcome with controls. |
| **Local-first AI** | Ollama runs locally by default. You can select Astra 6.3 through your signed-in ChatGPT session. Common view commands run without an AI call. |
| **Static stress research** | Archive published rupture inputs, calculate receiver-specific stress changes, compare saved runs and inspect verified samples on Earth. |
| **Research and export** | Work with statistical experiments, station recordings and source-linked figure, video and evidence exports. |
| **Responsive access** | Use dedicated mobile navigation and touch-friendly watch panels; launch the Windows workspace from its desktop icon. |

### Built for the smaller screen

<img src="docs/images/globe-touch.png" alt="Holding an earthquake marker over Indonesia to read the depth, place and UTC time" width="320">

<img src="docs/images/live-earth-mobile.png" alt="SeismoSphere on a phone with magnitude rings and the live timeline" width="320">
<img src="docs/images/model-watches-mobile.png" alt="SeismoSphere mobile interface with Earth visible above the model-watch sheet and bottom navigation" width="320">
<img src="docs/images/watch-distance-mobile.png" alt="Measuring a point inside a Vanuatu region watch on the north-up relief map" width="320">
<img src="docs/images/model-path-mobile.png" alt="Cyan arrows converge on a midpoint watch above the phone inspection panel" width="320">

A focused watch sheet keeps the globe in view while providing magnitude filters, evidence selection and explicit forecast-freezing controls. The mobile layout has been checked in desktop browser emulation; physical-device acceptance remains in progress.

*Screenshots show the running application with catalog data at capture time. Earth textures and lighting are illustrative composites, not live satellite imagery. Imagery: [Solar System Scope](https://www.solarsystemscope.com/textures/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), with texture layers from the Three.js examples; plate reference: PB2002 / fraxen; earthquake observations: USGS. See [sources and credits](#sources-and-credits).*

> **Research status:** Actively developed experimental software. Model-match scores are not calibrated earthquake probabilities, and configured pressure-transfer routes remain illustrative unless documented as source-traced. This is not an official warning system. See the [implementation status and remaining work](docs/BUILD-STATUS.md).

## Compare USGS and EMSC reports

Select an earthquake on the globe and choose **Compare with EMSC** or **Compare with USGS**. The comparison shows the latest archived revisions. A north-up diagram plots the horizontal separation, and a separate depth scale shows the two reported depths. Use **Compare in 3D** to inspect both positions beneath the terrain.

If the other catalog has a gap, the host or a paired controller can import the surrounding three-minute window. The app saves the retrieval receipt and checks again. Nearby reports remain candidates until reviewed. A provider revision can invalidate a previous confirmation.

[View the event comparison on mobile](docs/images/event-reports-mobile.png) · [Inspect the two reported origins in 3D](docs/images/event-origins-mobile.png)

Choose **Research → Compare USGS & EMSC**. The review opens on the latest 31 days of imported EMSC reports. Choose a candidate to compare origin time, coordinates, depth, magnitude scale and local receipt time. **Compare in 3D → Zoom to pair** shows the two reported locations in an ETOPO cutaway.

![USGS and EMSC origin comparison in the research workspace](docs/images/catalog-comparison.png)

[View the zoomed 3D comparison on mobile](docs/images/catalog-comparison-mobile.png)

Record a reason and mark the pair as the same earthquake, different earthquakes or unresolved. A provider revision calls for another review. The 31-day export groups confirmed pairs and retains each source report. Forecasts still use the configured single provider. See [how the review works](docs/CATALOG-IMPORTS.md#compare-reports).

## From rupture source to inspectable stress

![Verified Illapel static-stress samples at 10 km model depth in the Earth X-ray view](docs/images/static-stress-earth.png)

Open **Layers → Static stress**, select a retained USGS source receipt, and archive its published Coulomb input. The explorer runs local calculations with explicit receiver orientation, elastic properties and friction. Saved results reopen without recomputation and can be compared at identical sample locations.

Geographic placement requires a retained companion-file consistency check. Once verified, locate the samples in X-ray and click a point to inspect its exact Coulomb, shear and unclamping values. Local Qwen or subscription-backed Astra can explain the selected evidence; changing the selection withholds an outdated answer. Source JSON and geographic sample exports retain the data behind the visualization.

These are static model calculations, not observed pressure, calibrated earthquake probabilities or timed forecasts. The current geographic implementation supports a checked spherical mapping; other source conventions remain unsupported. See [setup, numerical checks and limitations](docs/STATIC-STRESS.md).

## Getting started

Double-click **Launch SeismoSphere.cmd**, or run `node server/index.mjs` with Node.js 24+. Open http://127.0.0.1:4318. The launcher starts the backend in a hidden window and reuses an existing instance. Port 4317 was already occupied and is left untouched.

The **SeismoSphere AI** desktop icon opens a dedicated Edge/Chrome app window, starts the local backend and requests a catalog refresh. It also starts the installed Ollama service if needed. Run `Create-DesktopShortcut.ps1` to recreate this installation's icon. The main interface uses translucent liquid-glass panels, an 8K desktop Earth, atmospheric shading and responsive phone controls.

Select the **catalog status** in the header to compare the latest earthquake's origin time with USGS feed generation, host receipt and the displayed cutoff. On launch, saved observations appear while the host checks USGS. A failed check or a feed older than 15 minutes switches the workspace to saved data. Select **Refresh now** to retry, or **Reload from host** on a paired viewer.

The orbital view uses light reflections on larger earthquake markers. Expanding rings identify arrivals during monitoring or forward playback. Ring sizes are visual cues, not measured shaking distances. Scientific mode and reduced motion disable the moving reflections.

If startup fails, the launcher displays the reason and saves it in `logs/startup-error.log`. Missing core globe assets trigger setup automatically, which requires an internet connection. Server failures also write details to `logs/server-error.log`. For terminal diagnostics, run `./Start-SeismoSphere.ps1 -NoBrowser`; failures return a nonzero exit code without opening a dialog.

Run `node scripts/setup.mjs` to restore local Three.js, Earth/plate assets and the source-verified CRUST1.0 columns. Crust preparation requires Python 3 (standard library only); the desktop launcher also restores missing crust assets automatically. Run `node scripts/setup-crust.mjs` to restore just these columns. LITHO1.0 layers require Python with NumPy and SciPy (available in the model runtime prepared by `scripts/setup-model.ps1`); `node scripts/setup-lithosphere.mjs` restores their verified nodes and display mesh, and the launcher restores missing layer assets. The runtime has no npm dependencies. Run `npm test` for the scientific and persistence tests.

## Working capabilities

- Hemisphere and radial cutaways with selectable sides, true-depth corridor projection, scientific/cinematic presentation, both AI controls and matching figure/video evidence. See [cutaway controls and limits](docs/HEMISPHERE-CUTAWAY.md).

- IASP91/ak135 modeled arrivals, exact manual waveform picks, preserved interpretation history, source-linked reproduction and both AI providers. See [phase analysis and interpretation limits](docs/PHASE-ANALYSIS.md).

- Registered prospective experiments with frozen rules and schedules, automatic matched-control issuance, fixed outcome assessments, explicit exclusions, immutable exports and local/Astra explanations. See [prospective experiments](docs/PROSPECTIVE-EXPERIMENTS.md).

- Append-only forecast result reviews after catalog corrections, original/latest assessment comparison, exact reproduction and local/Astra explanations. See [result history and preserved evidence](docs/RESOLUTION-REVIEWS.md).

- Dated Smithsonian global weekly volcano reports, source receipts, globe selection, local/Astra explanations and historical isolation. See [weekly report provenance and freshness](docs/WEEKLY-VOLCANOES.md).

- Five primary Earth controls, native Layers/Tools panels, visible hypothesis status and a bounded inspection stack. See [the Earth workspace](docs/EARTH-WORKSPACE.md).
- Spatial catalog sonification with camera-relative audio, magnitude/depth/age mappings, volume and chronological plotted-event sequences. See [audio behavior and verification limits](docs/SONIFICATION.md).

- NOAA ETOPO terrain and seafloor displacement, source-sample inspection, true-scale depth views, optional elevation colors and local/Astra explanations. See [relief provenance and display limits](docs/RELIEF.md).
- A real WebGL globe with 8K desktop / 4K mobile Earth imagery, separate cloud shell, night lights, atmospheric rim, plate geometry, event selection, depth-aware X-ray, model volumes, hypothesis paths and field, camera presets and sonification.
- Optional scientific rendering with an unlit day composite, solid markers, manual camera steps, persistent view preference and matching publication evidence. See [scientific view and browser limits](docs/SCIENTIFIC-VIEW.md).
- Responsive mobile workspace with one bottom sheet at a time, 44-pixel primary touch controls, safe-area handling, reduced-motion camera support and an installable manifest.
- USGS monthly live feed with automatic refresh on app opening, reconnect and return to the live workspace (after one minute), plus five-minute background refresh. Overlapping requests share synchronization; failures remain visible while saved data stays available. Observation revisions and provider provenance are preserved.
- Durable global and regional USGS/EMSC imports, including dateline rectangles, with pause/resume/cancel, restart recovery, adaptive chunks, retry and immutable receipts. Strict observation-history replay is distinct from revised-catalog event-time hindcasts. See [catalog imports](docs/CATALOG-IMPORTS.md).
- Configurable Dutchsinse-style research rules for deep triggers, geographic corridors, midpoints, silence contrasts, spacing, reflection and magnitude heuristics. Each score exposes its evidence and objections.
- Frozen prospective and hindcast records, exact input snapshots, SHA-256 chaining, SQLite update/delete guards, export, resolution and separate prospective statistics.
- Seeded uniform-area and empirical recent-activity controls with matched windows, magnitude envelopes and radii. Descriptive historical comparisons with future events withheld from generation.
- Resumable randomized-catalog experiments regenerate DS and matched controls for every synthetic catalog, preserve exact inputs and report conditional Monte Carlo comparisons. See [randomized controls and reproduction](docs/RANDOMIZED-CONTROLS.md).
- Local Ollama primary AI (Qwen 3.6 35B by default), optional Astra 6.3 via signed-in Codex, and an explicit deterministic evidence renderer. AI outputs are validated against a fixed list of UI actions; issuing forecasts remains a user action.
- Local neural retrieval uses nomic embeddings of relative seismic sequence graphs with outcome-free encoding and cached vectors. Its similarity is not a probability or a trained seismic GNN result.
- A locally trained weekly cell-graph model with separate training/validation/test periods, an ablation without neighbors, count baselines, immutable weights and Earth maps. Install its isolated CPU runtime with `scripts/setup-model.ps1`. See [learned-model methods and results](docs/LEARNED-MODEL.md).
- Historical experiment reports and their forecast records are immutable and separate from prospective evaluation. Interactive two-event geodesic midpoint exploration is available from event details.
- Regional temporal ETAS fitting with a published likelihood, frozen-parameter holdout scoring, optimizer diagnostics, conditional rate plots and exportable input snapshots. See [the model notes](docs/STATISTICAL-MODEL.md).
- Regional Gaussian spatial ETAS with finite-region integrals, training-only KDE comparison, immutable inputs and historical 1/7/10-day Earth component maps. Local AI and Astra receive cutoff-limited context for the selected run. See [spatial model notes and limits](docs/SPATIAL-ETAS.md).
- Regional magnitude completeness diagnostics: MAXC, b-stability, temporal/cell distributions, native-scale filtering, conditional bootstrap uncertainty, immutable snapshots and responsive SVG/JSON exports. Local Qwen and Astra can explain a selected saved sample. See [catalog completeness](docs/CATALOG-COMPLETENESS.md).
- Provider alias association, explicit USGS deletion revisions, stale-response rejection and a selectable single-provider research catalog. Open **Research lab → Model and dataset inventory → Review USGS withdrawals** to search blank-ID notices by UTC origin date or provider ID, see verified withdrawals, and export the evidence. A matching time and location only trigger a lookup. SeismoSphere requires an independent USGS response for the ID before retiring the observation. [Verification rules](docs/CATALOG-IMPORTS.md#withdrawal-review)
- Published Slab2 regional surfaces: 27 source grids, depth/uncertainty colors, supplementary branch points, source inspection, both brains and matching exports. See [surface provenance and restoration](docs/SLAB-SURFACES.md).
- Published USGS Slab2 depth contours and a genuinely clipped/capped Earth wedge with true-depth earthquake sections. See [geological view provenance and limits](docs/GEOLOGICAL-VIEW.md).
- Oblique geological sections defined by centre/bearing or two picked/typed endpoints, adjustable corridors, depth profiles and JSON/CSV/editable SVG export. Dateline/polar routes and fixed-section observation selection are supported.
- Private-LAN HTTPS phone access with single-use pairing, controller/viewer permissions, device revocation, expiry display and reviewed trust replacement. See [phone access and lifecycle instructions](docs/PHONE-ACCESS.md); physical-device acceptance is still pending.
- Earth video clips: native MP4/WebM capture, landscape/portrait canvases, pause/resume, optional catalog sound, cutoff disclosure and matching evidence. See [recording behavior and browser limits](docs/RECORDING.md).
- Publication figures: capture the current Earth as a 2400×1800 PNG or an SVG with editable captions and embedded evidence. Download matching JSON with the displayed revisions, analysis, filters, camera, credits and checksum. See [figure export](docs/FIGURE-EXPORT.md).
- Source-labeled event annotations follow orbit, depth views and sections, avoid workspace controls and accompany figure/video evidence. Keyboard activation reopens the event inspector.
- Smooth orbital focus and a controllable flight along a selected watch's illustrative route, including manual steps for reduced-motion users. See [camera travel](docs/CAMERA-TRAVEL.md).
- GEM mapped active faults: 16,195 preserved source traces, 1,585 local 3D projections, searchable attributes, nearest surface-trace queries, globe highlighting, copilot reference context and attributed publication export. See [mapped-fault provenance and limits](docs/MAPPED-FAULTS.md).
- NGL GNSS velocities: immutable IGS20 and plate-fixed solutions, 3D station arrows, reported uncertainties, source inspection, local/Astra explanations and attributed exports. See [GNSS sources and historical rules](docs/GNSS.md).
- Refreshed USGS volcano activity: official ground alerts and aviation codes, immutable source/poll history, source inspection, historical isolation, both brains and mobile Earth markers. See [status coverage and verification](docs/VOLCANO-ACTIVITY.md).
- Sourced craton reference: 114 mapped Archean basement regions, reworking distinctions, searchable original attributes, spherical boundary proximity, section clipping, local/Astra explanations and attributed exports. See [craton sources and restoration](docs/CRATONS.md).
- EarthScope station metadata and archived raw waveforms: selectable 3D station markers, exact microsecond samples, preserved source segments, immutable receipts, SVG/GeoCSV/JSON export and local Qwen/Astra explanations. See [instrument sources and limits](docs/INSTRUMENTS.md).

## Important scientific boundaries

The route configuration is a documented **illustrative research graph**, not an authenticated transcription of Dutchsinse's map. The briefs supplied broad rules but no exact map, weights or validation dataset. No calibrated probability or established pressure-transfer physics is claimed. Heterogeneous magnitude types are preserved, and Mw-equivalent moment heuristics disclose that approximation.

The strongest 180 source events per lookback are used in the initial pair search. Plate distance is to sampled PB2002 vertices, not a precise nearest fault segment. Numerical source analogues compare depth and magnitude; neural retrieval embeds a relative sequence description with a pretrained local text model. Neither retrieval method is a trained seismic graph network. A separate locally trained weekly cell-graph model now has frozen training/validation/test splits, a no-neighbor ablation, count baselines, Earth maps and reproducible exports; see [the learned model](docs/LEARNED-MODEL.md). Uniform-area null and recent-rate controls are not ETAS.

Revised historical catalogs cannot reconstruct exactly what an operator knew decades ago. Strict mode uses `observed_at` recorded by this installation; dates before installation contain no strict observations. The AI is instructed to use only cutoff-limited supplied context, but an LLM's pretrained knowledge cannot be erased: use the deterministic renderer for strictly auditable historical explanations.

The hash chain detects local alteration relative to its retained head. It is not an external trusted timestamp, and a machine administrator can replace the database. Export the head and snapshots to independent storage for stronger audit guarantees.

## Still required by the full brief

The graphics assessment still includes evaluating Unreal and Cesium against the current renderer. Other engineering work includes deployment hardening, additional stress models, regional ETAS validation and transformer-based analogue research.

Further work includes source-defined joins between overturned branches and their regular grids, additional global volcano reports and seismic networks, and measured subsurface fault geometry. The Dutchsinse corridor layer still needs an authenticated route map. Research checks remain open for catalog completeness across regions, event-graph discovery, prospective calibration and skill significance. The USGS and EMSC comparison currently supports human review and grouped exports. Combined-provider model inputs remain disabled. Physical phone and XR acceptance, in-headset workflows and sustained device testing also remain open. See [the acceptance checklist](docs/BUILD-STATUS.md).

## Data and privacy

The owner workspace binds to loopback and rejects foreign hosts/origins. Optional sharing binds authenticated HTTPS to one selected private-LAN address. Its separate HTTP bootstrap serves only setup instructions and a public certificate. Pairing, certificate trust, firewall setup, permissions and remaining physical-device checks are described in [phone access](docs/PHONE-ACCESS.md). This is intended for a trusted personal desktop and private network, not an internet-hosted multi-user service.

SQLite data lives in `data/seismosphere.sqlite`; copy the database with the app stopped for a consistent backup, or export the ledger in the UI. Ollama requests go to `127.0.0.1:11434`. Selecting Astra sends analytical context and the question through the locally installed, ChatGPT-authenticated Codex CLI. It consumes the user's subscription allowance and is subject to account access. No API key is extracted or embedded.

## Sources and credits

- [USGS live GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) and [FDSN catalog](https://earthquake.usgs.gov/fdsnws/event/1/).
- [Peter Bird PB2002 / fraxen tectonic plates](https://github.com/fraxen/tectonicplates), ODC Attribution. Cite Bird, P. (2003), An updated digital model of plate boundaries, G3, 4(3), 1027, doi:10.1029/2001GC000252.
- [Three.js](https://threejs.org/), MIT. Earth imagery in its examples derives from [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0, with cloud/bump layers prepared by the Three.js contributors. Original 2K normal/specular maps are from the Three.js planet examples.
- [Ollama Chat API](https://docs.ollama.com/api/chat).
- [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk) and [ChatGPT/Codex authentication](https://learn.chatgpt.com/docs/auth).
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) informs keyboard, contrast, motion and touch decisions; no complete conformance certification is claimed.

Textures are illustrative Earth composites, not live satellite imagery. Lighting is cinematic. Model layers are experimental; for emergency decisions consult official agencies.

Hypocenters are retained beneath the surface. Orbital mode adds separately rendered epicentral projections; X-ray reveals the hypocenters. Depth exaggeration is always labeled. At extreme exaggeration, depths that would pass the Earth's center are clamped to 4% of the displayed radius and the HUD reports `CORE CLAMP`.

D-SPF sums spherical Gaussian kernels centered on current drafts, weighted by model match / 100. The engine supports up to 40 targets. Frozen ledger overlays and tracked results add no weight. The angular kernel is `exp(-(1-cos(theta))/0.004)` and visual intensity is clipped to 0–1. It has no physical pressure unit and is not a probability field.

Open **Tools → Spatial Earth** for WebXR VR or AR. In VR, choose **Mantle** to step inside a snapshot of the filtered catalog at true depth. Point at an earthquake and choose **Locate** to inspect it, then select **Globe** to return to the current workspace. AR supports placing Earth on a detected surface. [Spatial Earth](docs/SPATIAL-EARTH.md) describes controls and the remaining physical device checks.

Inside Spatial Earth, **Ask** opens a custom question about the selected observation or leading visible draft. A controller keyboard and touch/physical-keyboard input support editing; answers use the same saved evidence through local Qwen or Astra.

The microphone beside the copilot input provides local dictation with editable transcripts. English uses the installed local Whisper model; other available languages use Windows offline speech. Review and insert the text, then send it to the selected local or Astra brain. See [Voice input](docs/VOICE-INPUT.md).

The spatial view now offers local/Astra explanations for selected earthquakes and draft watches, plus counterarguments and paged answers. It retains the original analysis cutoff and withholds responses after relevant context changes.
`Spatial Earth → Ask` also supports offline Dictate / Transcribe, installed-language selection and editable text before sending to local AI or Astra. See [spatial voice details](docs/SPATIAL-EARTH.md#immersive-dictation) for controls and physical-device verification limits.
Stations also provides [saved waveform frequency analysis](docs/SPECTRA.md): continuous-window selection, detrending, spectral tapers, source-linked CSV/JSON/SVG and local/Astra explanations.

Continuous station acquisition is available under **Stations**. Install its local decoder with `scripts/setup-instruments.ps1`, load current metadata, then Start, Stop and Capture an exact channel. Captures retain original SeedLink packets and work with the existing spectrum and AI tools. See [station acquisition and verification](docs/INSTRUMENTS.md#continuous-acquisition).

Saved recordings also support full StationXML response correction to displacement, velocity or acceleration, with explicit frequency/taper settings, physical-unit spectra/time-frequency maps and original-source exports. See [response correction](docs/RESPONSE-CORRECTION.md).


Route editing is available in **Tools → Route network**. Enter ordered waypoints or pick them on Earth, choose direction and explicit outgoing connections, record source provenance, then save a named revision. Saved forecasts never change when the network changes. See [Route network](docs/ROUTE-NETWORK.md).

Immediate copilot controls include “Show only targets above M6”, “Trace paths from Fiji”, “Find unresolved fulcrums”, “Show all watches”, “Remove plate labels”, “Use scientific view” and “Use cinematic view”. These exact view commands run locally without consuming AI usage; analytical questions still use your selected brain.


## Copyright and license

**Copyright © 2026 Blocpod. All rights reserved.**

SeismoSphere AI's original copyrightable project material is proprietary and is not offered under an open-source license. Use, modification or redistribution beyond applicable law or platform-granted rights requires written permission from Blocpod. See [LICENSE](LICENSE).

Third-party software, imagery and scientific datasets retain their respective copyrights, licenses and attribution requirements. Blocpod's notice does not claim ownership of those materials, underlying facts or third-party methodologies. See [NOTICE.md](NOTICE.md) and [sources and credits](#sources-and-credits).
