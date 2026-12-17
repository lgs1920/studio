# Arrow Widget Technical Specification

## First phase

Implement a repeatable, editable, straight arrow annotation for scene boards and video composition boards. The arrow is rendered with native SVG and uses the existing widget host for selection, positioning, scaling, rotation, persistence, and capture.

The first phase includes:

- A straight shaft with independently optional start and end arrowheads.
- Filled, transparent-outline, and gradient arrowhead fills.
- Editable shaft and arrowhead colors, opacity, shaft width, arrowhead length and width, shaft caps, and tip roundness.
- The standard widget host controls for moving, resizing, rotating, resetting, and removing an arrow.
- Stable SVG output for scene snapshots and video composition capture.

The first phase does not include geographic map anchoring, freeform paths, curved or hand-drawn presets, or endpoint drag handles. Map annotations can follow with a map-specific position and editing model.

## Widget contract

- Catalog ID: `arrow-widget`
- Component: `ArrowWidget`
- Editor: `ArrowWidgetEditor`
- Preview: `ArrowWidgetPreview`
- Type: `lgs-visual-widget`
- Availability: scene and video boards
- Repeatability: up to 50 instances
- Host-managed behavior: position, scale, rotation, persistence, z-index, and capture lifecycle
- Content: a static native SVG subtree with no canvas redraw or external dependency

The widget must use the existing widget manager for all transforms. It must not add its own positioning, scaling, or rotation system.

## Configuration

The instance configuration resolves from `configuration.elements[instanceId]`, then `configuration.user`, then `configuration.default`.

```yaml
configuration:
  default:
    strokeColor: "#ffffff"
    headFillColor: "#ffffff"
    headGradientEnd: "#55d6ff"
    opacity: 1
    strokeWidth: 6
    headLength: 30
    headWidth: 32
    startCap: "none"
    endCap: "arrow"
    headFillStyle: "solid"
    lineCap: "round"
    tipRoundness: 0
```

Supported values:

- `startCap` and `endCap`: `none` or `arrow`.
- `headFillStyle`: `transparent`, `solid`, or `gradient`.
- `lineCap`: `round` or `square`.
- `strokeWidth`: 1–12 logical pixels.
- `headLength`: 8–80 logical pixels.
- `headWidth`: 8–52 logical pixels.
- `tipRoundness`: 0–10 logical pixels.
- `opacity`: 0–1.

Invalid or missing values fall back to the catalog defaults.

## SVG geometry

The local SVG coordinate system points from left to right. The host applies the saved position and rotation. An arrowhead replaces only its corresponding shaft endpoint; the shaft must meet the head base without a gap. Start and end arrowheads use mirrored geometry.

Transparent arrowheads render as open stroked paths. Solid arrowheads use `headFillColor`. Gradient arrowheads use a unique SVG linear gradient from `headFillColor` to `headGradientEnd`. The shaft uses `strokeColor`, `strokeWidth`, and `lineCap`.

Tip roundness applies to the arrowhead tip. It must not change the saved widget rotation or its local origin.

## Editor

The widget drawer exposes controls for start and end caps, arrowhead fill style, shaft color, arrowhead fill colors, shaft width, head length, head width, tip roundness, and opacity. Show the gradient end color only when gradient fill is selected.

Editing a particular arrow writes to its instance configuration and never mutates the shared defaults. The standard widget host remains responsible for moving, scaling, and rotating the annotation.

## Acceptance criteria

- Multiple arrows can coexist on scene and video boards and can be selected independently.
- Each arrow can be moved, resized, rotated, reset, and removed through the existing widget host.
- The user can set either or both arrowheads and can select transparent, solid, or gradient head fills.
- The shaft meets the arrowhead bases without visible gaps at supported sizes.
- SVG gradient identifiers remain unique when multiple arrow widgets are rendered together.
- Arrow SVG output is included in scene snapshots and video composition capture.
- Map anchoring and freeform or hand-drawn geometry remain follow-up work.
