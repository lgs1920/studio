# Arrow Widget Technical Specification

## First phase: scene and video

Implement a repeatable, editable SVG arrow annotation for scene boards and video composition boards. The existing widget host manages selection, position, size, rotation, persistence, z-order, and capture.

The first phase includes:

- Native SVG geometry with a smooth path that can bend, loop, and arc through draggable control points.
- A path editing mode: drag the shaft to add a point, then drag that point to shape the path. Repeat anywhere on the same arrow to add further curves. Existing points can be moved or removed.
- Independent start and end markers: none, arrow, circle, or bar.
- Three shaft types: line, constant-width filled surface, and tapered surface.
- Transparent, solid, or gradient surface and arrowhead fill.
- One configurable outline color and width shared by the shaft and both ends.
- Adjustable shaft width, taper, arrowhead length and width, arrow tip radius, line caps, and opacity.
- The standard widget host controls for moving, resizing, rotating, resetting, and removing an arrow.
- Stable SVG output for scene snapshots and supported video composition capture.

Map placement and map-specific transforms are a later phase. The scene and video path editor does not add geographic anchoring.

## Widget contract

- Catalog ID: `arrow-widget`
- Component: `ArrowWidget`
- Editor: `ArrowWidgetEditor`
- Preview: `ArrowWidgetPreview`
- Type: `lgs-visual-widget`
- Availability: scene and video boards
- Repeatability: up to 50 instances
- Host-managed behavior: position, scale, rotation, persistence, z-index, and capture lifecycle
- Content: a native SVG subtree with no canvas redraw or external drawing dependency

All widget transforms must continue to use the existing widget manager. The arrow must not add another positioning or rotation system.

## Configuration

Configuration resolves from `configuration.elements[instanceId]`, then `configuration.user`, then `configuration.default`.

```yaml
configuration:
  default:
    shaftType: "line"
    shaftColor: "#ffffff"
    fillColor: "#ffffff"
    gradientEnd: "#55d6ff"
    borderColor: "#000000"
    borderWidth: 1
    opacity: 1
    strokeWidth: 6
    headLength: 30
    headWidth: 32
    startCap: "none"
    endCap: "arrow"
    fillStyle: "solid"
    lineCap: "round"
    tipRoundness: 0
    taperStartRatio: 0.2
    controlPoints: []
```

Supported values:

- `shaftType`: `line`, `surface`, or `tapered`.
- `startCap` and `endCap`: `none`, `arrow`, `circle`, or `bar`.
- `fillStyle`: `transparent`, `solid`, or `gradient`.
- `lineCap`: `round` or `square`.
- `strokeWidth`: 1–12 logical pixels.
- `borderWidth`: 0–4 logical pixels.
- `headLength`: 8–80 logical pixels.
- `headWidth`: 8–52 logical pixels.
- `tipRoundness`: 0–10 logical pixels.
- `taperStartRatio`: 0.1–1.
- `opacity`: 0–1.
- `controlPoints`: up to 64 local SVG coordinates, ordered along the arrow path.

Missing or unsupported appearance values fall back to defaults. Path edits must be written only to the selected arrow instance and must never mutate shared presets.

## SVG geometry and interaction

The local SVG path starts at the left endpoint and ends at the right endpoint. Its smooth curve passes through the saved control points; each additional point lets the user shape another bend or loop. The editor displays point handles only while path editing is enabled.

Dragging the shaft inserts a point at the nearest path segment and follows the pointer until release. Dragging an existing handle moves that point. Keyboard controls can move a focused point, remove it, or add a point from the shaft. Editing handles are excluded from captured frames and exports.

The line shaft uses `shaftColor` and `strokeWidth`. Surface shafts use the selected fill style and share the border with their endpoint marker. Tapered shafts grow from `strokeWidth * taperStartRatio` at the start to `strokeWidth` at the end. Arrowheads align with the local path tangent; start markers mirror the end geometry. `tipRoundness` rounds arrow tips without changing the saved widget rotation or path origin.

Gradient identifiers must be unique when multiple arrow widgets appear in the same scene. Geometry and appearance remain SVG so the host can capture it with the existing scene and video pipeline.

## Editor

The drawer exposes path editing, start and end markers, shaft type, fill style, shaft and fill colors, shared border color and width, shaft width, taper ratio, arrowhead length and width, arrow tip radius, line caps, and opacity. Show fill colors only when the selected shaft or endpoint uses a fill; show the gradient end color only for a gradient.

The standard widget host remains responsible for moving, resizing, and rotating the annotation. It must not move the widget while the user is dragging a path point.

## Acceptance criteria

- Multiple arrows can coexist on scene and video boards and can be selected and edited independently.
- Each arrow can be moved, resized, rotated, reset, and removed through the existing widget host.
- A user can add multiple curve points to one arrow by dragging its shaft, then move or remove each point to reshape the path, including loops and arcs.
- Start and end markers can be selected independently.
- Line, constant-width surface, and tapered surface shafts render with their configured fill and the shared border.
- The shaft meets filled arrowhead bases without visible gaps, including when both ends have arrowheads.
- Colors, fill style, border, widths, tip radius, line caps, taper, and opacity update on the selected instance.
- SVG arrow content is included in scene snapshots and supported video composition capture, with editing handles hidden.
- Geographic map placement and transforms remain a later phase.
