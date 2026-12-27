---
name: lgs-1920-studio-css-theme-system
description: Create or repair LGS1920 CSS themes, design tokens, nested styles, light and dark contrast, on-map colors, widget styling, and responsive visual states.
---

# CSS Theme System

Use for visual styling, theme changes, contrast issues, and new component states. Inspect nearby CSS, theme declarations, Web Awesome tokens, and project style rules first.

Rules:

- Prefer existing project and Web Awesome tokens over hard-coded colors.
- Check the installed component reference before styling a Web Awesome control.
  Prefer its attributes, then documented custom properties, then named CSS parts
  such as `::part(button)`. The generic `::part(base)` alias is deprecated.
- Use nested CSS syntax with `&` as required by the repository.
- Add an English comment explaining every new CSS custom property.
- Verify text, icons, disabled controls, selected states, overlays, and map backgrounds in each supported theme.
- Keep capture and on-map styling independent from editor-only affordances.
- Preserve responsive behavior and avoid layout shifts during Replay or export.
- Preserve the shared settings-row pattern: use `label-at-start` and
  `half-width` for controls in an equal two-column row. Keep numeric slider
  bounds in the control properties; do not add min/max endpoint labels beneath
  sliders.

Test visual state behavior through focused component tests and build validation. Do not add an external CSS framework.
