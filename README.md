# AR-Laser-iPad-Demo

## V4: physical green laser calibration prototype

Open [index_V4.html](./index_V4.html) over HTTPS with `v4-green.mjs` served
alongside it. Start AR and tap the floor once. Aim the reticle at the same
flat, vertical wall that carries the physical green laser. Hold the iPad
steady and keep a clear section of the line in view. If the wall hit drops
in and out, tap while aiming at the wall to pin the current plane. Use
**Recalibrate** before switching walls.

The calibration status reports whether the Viewer supplies color, whether a
green segment was found, and whether the segment could be placed on the wall.
If continuous delivery times out, V4 tries the Viewer's single-frame request
when available. The status distinguishes no callback from callbacks without
pixel buffers; neither confirms that camera-data permission was granted.
If a frame arrives but cannot be decoded, the status identifies the failed
check and reports the buffer count, dimensions, row stride and payload byte
lengths. These diagnostics do not include image contents.
Compare the displayed green height to a tape measure. Adjust the blue offset
with the height buttons or enter a blue height in meters. **Finish
Calibration** freezes the last accepted observation and the blue line's
position; the blue height can then be changed without tracking the physical
laser. **Recalibrate** starts a new observation without losing the floor
reference. The expandable map shows the observed green segment, the blue
line, and the same V2 reference grid. After locking, green is a snapshot.

V4 needs the iOS WebXR Viewer's experimental `computerVision` bridge and
user authorization, not just a visible camera background or working V2
hit tests. It processes frames locally and does not save or upload them.
If the installed Viewer cannot deliver usable frames, **V2 Manual Mode**
preserves floor, tap-to-place blue anchors and the expandable map. V4 does
not scan a room or use LiDAR depth. It assumes the visible green segment is
on the selected wall and does not extend the segment around corners. Verify
measurements with a physical tool.

Run `node --test tests/v4_green_test.mjs` for synthetic color and wall-ray
checks. The tests do not establish Viewer or iPad compatibility.

## V3: automatic wall scan prototype

Open `index_V3.html` over HTTPS in a WebXR viewer with hit testing and DOM
overlay support. Start AR, aim at the floor and tap once to lock the floor
reference. Slowly sweep the reticle across a vertical wall; a blue estimated
line appears when enough consistent surface hits are available. The height
controls and expandable map work as in V2.

If needed, select **Calibrate wall** and tap a vertical wall, then continue
scanning across it. Up to two calibration taps are allowed per reset. A
calibration starts a new sample sequence; it cannot establish a full wall from
one point. Reset or ending the AR session clears all results and calibrations.

V3 uses the hit-test pose's surface normal and fits short sequences of hits;
it does not access a room mesh or LiDAR point cloud. It does not extrapolate
into unscanned gaps or automatically connect corners. The displayed length is
the sum of estimated segments, which can overlap if a wall is scanned again.
Furniture and other vertical surfaces can be mistaken for walls, tracking may
drift, and projecting a hit to the selected height assumes a vertical wall.
Verify alignment and measurements against physical tools before relying on
them. Actual compatibility and quality depend on the viewer and device.

Run the simulated scanning and interaction checks with
`node tests/v3_scan_test.cjs`. These checks do not replace testing on an iPad.

## V2: 3D measurement map

Open `index_V2.html` over HTTPS in a WebXR AR viewer that supports hit testing
and DOM overlays. Allow camera access, start AR, aim at the floor and tap to
set the floor reference. Tap wall positions to add anchors and connect them
with a blue line. The height controls adjust all anchors; Reset clears the
measurements.

The map shows the floor reference (cyan), wall anchors and laser (blue), and
the current device position and direction (orange). Tap the map or Expand to
inspect it, drag to rotate, pinch to zoom, and use Reset view to reframe the
measurements. The grid is a visual reference, not detected room geometry.
Measurements are approximate and depend on AR tracking and the selected
points. They are cleared when the AR session ends because its coordinates
cannot be reused in a new session.

The map does not read a LiDAR point cloud, detect room geometry, or persist
measurements. A LiDAR-equipped iPad alone does not guarantee that its viewer
exposes these capabilities. V1 remains available as `index_V1.html`.