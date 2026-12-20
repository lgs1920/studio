
### replay expert

- Improve the Expert Replay drawer by reusing the settings behavior from Simple mode.
- Investigate and fix performance issues in Expert Replay.
- Allow the CamBall to be shown or hidden from the Replay banner.
- Show a loading state while the Replay scene loads. Blur the full Replay view,
  keep the widget-loading message readable above the blur, and hide timeline
  actions during loading.
- Investigate slowdowns during Replay passes near POIs and determine whether
  the Replay timeline should account for them.
- Investigate and fix backward jumps in Replay progress when seeking while
  Scene view is active.

### Replay basic

### Replay Expert

- In Replay Expert Scene view, provide a Settings button that opens the corresponding settings drawer.

### Replay shared

- Position Replay drawers below the banners and account for each banner's current placement.

### Timeline


- When a Timeline clip is clicked, select it in the list and editor, and move the cursor to the clip's start.
- When a POI marker is clicked, open that POI in the list.
- Handle POI creation and deletion, including updating the rail track when a nearby POI changes.
- Constrain dynamic widget clips to the Replay phase.
- Do not constrain non-dynamic widget clips to the Replay phase.

### Widgets
- Improve widget interactions while Scene view is active in Replay.

### Record

- Investigate why Standard mode cannot record at 1080p when HQ mode succeeds.

- Allow users to increase or decrease recording quality and show the corresponding status messages.

- Reassess HQ mode because it is currently unusable.
- Investigate the moving black marker.
- Investigate the error that still occurs without a user-facing message.
