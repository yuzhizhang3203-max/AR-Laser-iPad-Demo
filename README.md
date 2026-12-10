# AR-Laser-iPad-Demo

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