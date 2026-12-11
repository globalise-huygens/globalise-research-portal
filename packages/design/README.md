# Design 

## naming notes

the main idea: keep this simple. names should tell us what something actually is, and files should live with the feature that owns them.

- `design` is only for small things we can really reuse, like `ToolButton`, `Toggle`, `Checkbox`, `FloatingToolbar`, `Popover`, and `Tooltip`
- manifest-specific things stay in `manifest`. so: `ManifestViewer`, the content warning, the metadata sidebar, and the manifest controls
- facsimile, transcription, and metadata-specific things stay in their own packages. for example `FacsimileTooltip`, not just another generic `Tooltip`
- name the component after what it is, not only where it happens to sit on the screen
- use the shortest name that is still clear. `ManifestViewer`, `FloatingToolbar`, `Popover`, etc
- avoid names like `Surface`, `Wrapper`, or `Layout` when they do not really explain anything
- do not keep compatibility aliases when nothing uses the old name anymore

for css:

- each component gets one short kebab-case root, like `.manifest-viewer`, `.floating-toolbar`, or `.entity-menu`
- parts inside it can stay short because they are scoped: `.manifest-viewer .top-bar`, `.entity-menu .content`
- keep child selectors nested inside their component root where possible. this keeps the css that belongs together in one place instead of repeating the root all through the file (see example below)
- if the html already explains the part, just use that: `.entity-menu h3`
- use aria, pseudo-classes, or `data-*` for real state. not only as another styling hook
- do not add `gds-` prefixes or BEM names such as `entity-badge__icon`. use `.entity-badge` with a nested `.icon`
- when updating a component, rename its JSX, styles, and necessary usages together. leave unrelated components alone

```css
.manifest-viewer {
  .top-bar {
    /* ... */
  }
  .sidebar {
    /* ... */
  }
}
```

`src/styles.css` stays the public css entry. shared tokens are in `src/styles/globals.css`, general component css is collected by `src/components/ui/ui.css`, and a component can have its own matching css file when needed

Entity and annotation colours live in `src/styles/annotations.css`: the palette,
family roles, and shared text highlight colours. Components use those variables;
they do not maintain their own palettes. Type-to-family mapping lives in
`packages/common/src/PresentationFamily.ts`.

## icons

These icons are [Material Symbols](https://fonts.google.com/icons) by Google, licensed under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0):

- `IconArrowTopRight`
- `IconClose`
- `IconConcept`
- `IconCopy`
- `IconDownload`
- `IconEntityCommodity`
- `IconEntityDate`
- `IconEntityDimensions`
- `IconEntityDocument`
- `IconEntityOrganisation`
- `IconEntityShip`
- `IconEvents` (Material Symbols Sharp: timeline)
- `IconExpandSection`
- `IconExternalLink`
- `IconFitWidth`
- `IconLeftPanelClose`
- `IconLeftPanelOpen`
- `IconMenu`
- `IconProgressActivity`
- `IconSearch`
- `IconShowMore`
- `IconToll`
- `IconEntityPolity` (Material Symbols Sharp: groups)
- `TranslateIcon`
