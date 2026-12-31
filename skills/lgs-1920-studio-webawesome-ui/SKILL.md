---
name: lgs-1920-studio-webawesome-ui
description: Build or style LGS1920 interfaces with Web Awesome 3, FontAwesome, project themes, drawers, toolbars, forms, menus, and responsive layout.
---

# WebAwesome UI

Use this skill for new or redesigned UI. Inspect nearby components, theme tokens, existing Web Awesome usage, and `.aiassistant/rules/development-standards.md` first.

The project baseline is Web Awesome Free `3.16.0` from
`@awesome.me/webawesome`, matching the package manifest and lockfile. Use the
`webawesome` and `webawesome-design` skills under
`node_modules/@awesome.me/webawesome/dist/skills/` for version-matched guidance.
Follow Studio's conventions and use its existing React wrappers.

Web Awesome 3.16 adds experimental `wa-ambiance` for image-derived colors
and `wa-timeline` with `wa-timeline-item` for chronological event lists.
Use Studio's existing `@lgs1920/timeline` integration for Replay editing.

When the installed Web Awesome version changes, review the
affected component guidance, tokens, patterns, and React wrapper APIs
against the official changelog and component references. Update this skill and
the project baseline when needed, then run its structural validation and the
relevant component tests. Record unresolved compatibility or unavailable
verification as follow-up work.

Workflow:

1. Inspect the installed Web Awesome components, APIs, React wrappers, and official references before designing a custom UI solution. Prefer a suitable Web Awesome component or utility.
2. Implement custom UI behavior only when Web Awesome cannot meet the requirement; validate that limitation against the installed component references and briefly explain why custom behavior is necessary before implementation.
3. Keep layout responsive and consistent with the project drawer, toolbar, and on-map conventions.
4. Use Web Awesome tokens and project CSS variables. Every new CSS custom property needs an English purpose comment.
5. Preserve keyboard access, disabled and selected contrast, focus behavior, labels, and loading or error states.
6. Use FontAwesome icons through the existing integration and add shortcut documentation when introducing shortcuts.
7. Test the component at narrow and wide layouts and in light or dark theme contexts when relevant.

## Tooltips

Do not use native HTML `title` attributes in interactive application UI. Use
Web Awesome's `WaTooltip` React wrapper or `<wa-tooltip>`, associate it with a
stable unique target `id` through the tooltip's `for` attribute, and keep an
accessible name on icon-only controls. Preserve semantic title data, document
titles, SVG `<title>` elements, and title metadata required by exported documents.

## Form controls and sizing

Use native `input` and `change` events for form value changes, and check the
component reference for its `wa-*` events and React wrapper props. Use the
documented size values `xs`, `s`, `m`, `l`, and `xl` where supported.

Use `label-at-start` for every labeled Web Awesome form control by default, including inputs, number inputs, selects, switches, sliders, and groups. Supply the visible label through the component's `label` property or label slot. Choose another placement only when the component's established design requires it.

Every switch label must be clickable and toggle its switch. Put the visible label inside the `WaSwitch` label slot whenever possible. If the design places the visible label outside the switch, give the switch a stable `id`, associate the label with it, and forward label clicks to `switch.click()` with the browser's default label action prevented so the switch never toggles twice. Do not leave a visible heading beside a switch that is only labelled by hidden text.

For a compact `wa-switch[label-at-start]` whose toggle should sit directly beside its label, add the `width-auto` attribute. If the row still needs a fixed or half-width column, apply that width to a wrapper and keep the switch itself compact.

Use the shared `half-width` class for a control intended to take half of its available row. To place two controls side by side at 50% each, use an equal two-column layout and apply `half-width` to both controls. Check the Web Awesome parts and component-scoped CSS so `label-at-start` does not accidentally shrink a control within its column.

For labeled controls in a two-column settings row, use `label-at-start` and the
shared `half-width` class so the control fills its assigned column. Keep
numeric slider bounds in the component's `min` and `max` properties; do not
display those bounds below the slider through `slot="reference"`. Use the
slider tooltip and `valueFormatter` when the current value needs to be shown.

## Drawer lifecycle events

`wa-after-hide` bubbles, and Web Awesome descendants such as `wa-tooltip` emit it when they hide. A slider with `withTooltip` can therefore emit `wa-after-hide` while its drawer remains open. In a drawer's `onWaAfterHide` handler, act only when `event.target === event.currentTarget`, so only that drawer's own hide event changes drawer state. Do not blanket-stop slider event propagation to prevent descendant lifecycle events from reaching the drawer.

## Icons

Every application button or action control must get its icon and visible or accessible action label from `src/core/ui/metadata/uiActionCatalog.js` (`UI_ACTIONS`). Add a missing semantic action there before using it; do not put its icon name or action label inline in a component. Reuse `UI_ICONS` for entity and status icons, `UI_LABELS` for shared entity labels, and `UI_ROTATION_DIRECTIONS` for rotation controls. Keep distinct actions under distinct semantic keys even when they share a glyph. Use `src/core/events/shortcutPresentation.js` for shortcut labels and icons. Dynamic domain data whose icon is supplied by its own records may keep that mapping in its domain catalog.

Use the native Web Awesome icon component or its React wrapper for all UI icons. Use the
Font Awesome `iconName` in kebab case as the public `name`, such as `camera-sliders`. Do not
expose JavaScript export names such as `faCameraSliders` or Font Awesome definition prefixes
such as `fak` and `fakd` in component props.

Omit `family` for the default `classic` family. Specify `family` for `duotone`, `brands`,
`sharp`, or another non-default family, and specify `variant` when the selected icon depends
on a style. Custom kit imports belong in the application bootstrap and must be passed to the
generic resolver in `src/Utils/useWebAwesomeKits.js` once at application initialization. The resolver uses
the requested family and variant, keeps the first matching definition from the ordered kit list,
and delegates missing icons to Web Awesome's default resolver.

Keep CSS class names owned by their component. When adapting an icon pattern from another
component, reuse the rendering or styling technique but define a component-scoped class; do not
attach an unrelated domain class such as `poi-duotone-icon` to inherit its styling. Share a class
only when it has an explicit domain-neutral contract.

See [the icon system specification](../../tech-doc/specs/ui-widgets/CORE-UI-ICONS-SPEC.md)
for the complete contract and extension rules.

Do not introduce another component library, generic utility CSS, or inaccessible icon-only controls. Add focused interaction tests.
