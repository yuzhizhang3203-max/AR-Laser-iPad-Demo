# AR-Laser-iPad-Demo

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