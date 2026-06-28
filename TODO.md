# TODO - PHASE 5 — Continue Watching & Metadata

## Step 1: Metadata sheet UI (swipe up)
- [ ] Implement a Google-Photos-like metadata bottom sheet overlay in `src/components/media/MediaViewer.js`.
- [ ] Wire gesture: detect **swipe up** to open sheet when viewing image/video.
- [ ] Provide a fallback open mechanism (existing Info action) if swipe-up can’t be implemented via current gesture layer.

## Step 2: Metadata component + rendering
- [ ] Create `src/components/media/MediaMetadataSheet.js`.
- [ ] Render loading state, empty state, and the metadata fields list.
- [ ] Support all requested fields: file name, size, resolution, dimensions, created/modified/uploaded, backup date, location, album, duration, device, storage path, owner.

## Step 3: Backend metadata loading
- [ ] Verify whether media items already include full metadata.
- [ ] If missing, implement `mediaService.getMediaDetails(...)` and connect it to the sheet.
- [ ] Cache metadata per media item during viewer session.

## Step 4: Playback resume verification
- [ ] Ensure “Continue Watching / Start From Beginning” remains intact after adding metadata sheet.
- [ ] Confirm progress saving on pause/seek/background and automatic resume after network interruption (as per existing video resume logic).

## Step 5: Tests / manual QA
- [ ] Manual test flow:
  - open video/image -> seek/pause -> background -> return -> prompt correctness
  - swipe up -> metadata loads
  - network interruption during playback -> resume behavior
- [ ] Fix any regressions.

## Step 6: Swipe-up gesture wiring
- [ ] Extend `ZoomableMedia` usage from `MediaViewer` to detect swipe-up.
- [ ] Add/implement a `onSwipeUp` callback path (mirrors existing `onSwipeDown`).


