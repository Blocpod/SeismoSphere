# Orbital camera and path travel

## Follow a watch or saved corridor

Select a watch and choose **Fly path** to follow its stored path. **Tools → Fly path** uses the selected watch or the first visible watch. Matched controls have no route. For a saved research corridor, open **Layers → Inspect routes**, select the route and choose **Fly this corridor**. The panel names the route and identifies its saved revision and source status.

![A flight from the Aleutians to Cascadia passing the Gulf of Alaska](images/flight-aleutians.png)

The light marker tracks the camera destination along great-circle segments. The slider measures cumulative distance on the reference sphere. Its diamonds mark intermediate stops. Scrub to inspect coordinates between stops, use the arrows to revisit a bend, or change camera speed. Pausing and resuming preserves your position. At the end, choose **Restart** to return to the first stop. **End flight** returns to the selected watch when one is open.

Travel follows the stored waypoint order, including both sides of a midpoint watch. The animation represents camera motion only. It has no physical travel time and does not modify any forecast or outcome. Figure metadata includes route points and the current location. [Recording](RECORDING.md) also retains the flight location for each captured frame.

The camera moves to a route in 0.65–1.4 seconds, easing the rotation and pulling back on long turns. It then follows the surface and slows at each waypoint. Dragging Earth or requesting another focus cancels the flight. Resizing and switching tabs pause it. Reduced motion and [scientific rendering](SCIENTIFIC-VIEW.md) use manual controls with immediate focus.

On phones the camera centers the destination in the space above the controls.

<img src="images/flight-aleutians-mobile.png" width="320" alt="Flight distance, camera position and touch controls beneath Alaska">

Run `node scripts/camera-check.mjs` for orbit geometry, cancellation and reduced motion. Run `node scripts/path-follow-check.mjs` for desktop and narrow WebKit views, source-linked route selection, scrubbing and the return to a watch.

## Selected-event focus annotation

A compact label and leader line follow the selected earthquake during orbit and zoom. The anchor is explicitly labeled surface projection, hypocenter or projected section. Magnitude type and catalog depth remain source values even when display depth is exaggerated. X-ray uses the same depth scaling/core clamp as the points; sections use the same true-depth projection. Surface anchors follow enabled positive ETOPO relief.

The label follows all filtered globe points or the current section corridor, independently of list pagination. Filtering the event out hides it; new catalog revisions replace its readout. Historical timeline changes clear selection. Orbital labels hide on the far hemisphere or outside the camera frame. Placement tries six nearby positions, avoiding visible panels and primary controls; if none fits, the label hides while the existing event details remain available. This is hemisphere culling, not per-mountain occlusion testing. Long place names truncate visually and remain complete in the keyboard-accessible button name and reopened details.

Activating the annotation opens the existing event inspector. It does not issue a watch or ask an AI. The UI has no extra annotation animation; it tracks the existing camera and respects its reduced-motion setting. Publication figures include an anchor ring, source caption and exact projected coordinates in evidence. Native camera videos draw the selected anchor and a compact caption; submitted-frame evidence records its source identity, world point and screen coordinates.

`scripts/focus-annotation-check.mjs` exercises eight fresh Chrome/WebKit layouts, keyboard reopening, back-hemisphere hiding, 5× depth geometry, true-depth sections, figure evidence, historical clearing and a Chrome video with per-frame annotation evidence. Physical-device and full visual acceptance remain open. The X-ray button state is now updated in the shared renderer method, fixing a stale active button after returning to the mobile Earth tab.

## Keyboard and motion preferences

Tab to the Earth canvas to rotate with arrow keys (5°, or 15° with Shift), zoom with plus/minus, and reset with Home. A visible focus border and accessible instructions identify the control. Tab leaves the canvas normally; browser modifier shortcuts are preserved. Navigation cancels an active camera flight without changing observation or model layers. Zoom respects the same minimum/maximum distances as pointer controls.

Changes to the system reduced-motion preference take effect immediately: camera flights and automatic orbit stop, camera damping is disabled, and source-marker pulses follow the updated preference. Restoring motion does not automatically restart an orbit. Scientific rendering continues to suppress motion independently.

### Deep earthquake inspection

Selecting an earthquake deeper than 300 km offsets the X-ray camera so the two ends of the depth line remain visible. The surface point uses the spherical datum, independent of relief. The depth control scales the distance from that datum. The displayed catalog depth stays unchanged.

The event profile and cutaway use the same great-circle corridor and clip the same Slab2 contour segments. The profile has separate distance and depth axes. Opening the cutaway resets the radial scale to 1× and fixes the corridor to the selected bearing. Exit restores the previous depth scale. The illuminated layer texture is decorative and Scientific mode uses flat colors.
