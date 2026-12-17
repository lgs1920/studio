
### replay expert

- Improve the Expert Replay drawer by reusing the settings behavior from Simple mode.
- Investigate and fix performance issues in Expert Replay.
- Allow the CamBall to be shown or hidden from the Replay banner.

### Replay basic
- Investigate reusing the Expert Replay banner in Basic Replay and removing its related widget.

### Timeline


- When a Timeline clip is clicked, select it in the list and editor, and move the cursor to the clip's start.
- When a POI marker is clicked, open that POI in the list.
- Handle POI creation and deletion, including updating the rail track when a nearby POI changes.
- Constrain dynamic widget clips to the Replay phase.
- Do not constrain non-dynamic widget clips to the Replay phase.

### Widgets


### Record

- During recording, when Picture-in-Picture is active and dialogs are open, investigate whether the dialogs can be rendered inside the PiP window.
- When the PiP window closes, restore its open dialog in the main window.

- Keep PiP active when a dialog opens; opening a dialog currently closes PiP.
