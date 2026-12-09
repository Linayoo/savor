# 011: Preparing photos

Status: done

## Problem

After picking several photos from the library, nothing shows in the card for a few seconds, so it looks as if the pick failed. Measured on an iPhone SE simulator on 2026-12-09, with 10 photos: the picker decoded and re-encoded each JPEG and PNG one after another before returning any of them (940 ms for a 12 MP JPEG), then the thumbnails took about 0.7 s more. This spec shows the photos' progress from the moment the picker closes, and removes the re-encoding.

## Behavior

1. From the moment the library picker or the camera opens, the card holds one tile saying "Preparing photos…". It's hidden behind the picker, and shows once the picker closes, until the picker returns its photos. The app can't know how many photos were picked before then, so it's one tile. If the picker is cancelled, the tile goes.
2. When the picker returns, each photo gets its own tile, in the download placeholders' warm colour, replaced by its thumbnail as soon as it has loaded.
3. While any photo is still preparing, Keep (or Save) and the photo button are disabled, and dimmed.
4. A photo that can't be loaded, for example in a format the phone can't read, shows "Couldn't load this photo" on its tile. Tapping the tile removes it, like any photo in the card. Keep keeps the moment without the photos that failed; if nothing else is left to keep, there's nothing to keep, as with an empty card.
5. If the picker fails as a whole, one line under the card says "Couldn't add the photos. Try again." It goes with the next pick, or when the moment is kept.
6. The library picker returns the original files instead of re-encoding them (`quality: 1`), so HEIC, JPEG, PNG and DNG photos are kept on the phone as they are, as docs/privacy.md says. The camera still encodes its photo as JPEG at 0.8, since it has no original file.
7. Upload copies don't change (spec 006): each is decoded, bounded to 2048 px and encoded as a new JPEG at 0.8, which leaves EXIF, including GPS, behind, whatever the original's format. A format the phone can show can also be decoded for the upload copy, since both use iOS's image decoder; a photo that can't be shown is never kept (behavior 4).

## Data model

None. The draft photo in the card gains a state (preparing, ready or failed), in memory only.

## API

None.

## UI notes

- Tiles are 64×64 like the thumbnails today, background `#EFE3D2` like the download placeholders, with 11 pt text in `#6B6158`.
- The preparing tile's VoiceOver label is "Preparing photos"; a failed tile's is "Photo couldn't load. Remove photo".
- Measured times, iPhone SE simulator, 12 MP photos, from the picker closing (ms):

  | Step                                       | `quality: 0.8` | `quality: 1` |
  | ------------------------------------------ | -------------- | ------------ |
  | JPEG: load, decode, re-encode / file copy  | 940            | 170          |
  | PNG screenshot, each                       | 190–310        | 30           |
  | HEIC, each                                 | ~75            | ~30          |
  | Picker closed → all 10 returned            | 1,990          | 490          |
  | Thumbnails shown after that                | 680            | 730          |
  | Copy into the app's folder on Keep, all 10 | 26             | 22           |

  On a real iPhone, originals kept in iCloud are downloaded first, which the tiles make visible but nothing in the app can shorten.

## Acceptance criteria

- [x] Given I open the library picker or the camera, then the card shows "Preparing photos…" until the picker returns, and nothing if I cancel. Verified: moments-screen tests (library and camera, cancel); manual check on the iPhone SE simulator, 2026-12-09.
- [x] Given the picker returned photos, then each shows as a placeholder tile until its thumbnail has loaded. Verified: moments-screen test; manual check with 10 large photos, 2026-12-09.
- [x] Given a photo still preparing, then Keep (or Save) and the photo button are disabled. Verified: moments-screen tests; manual check, 2026-12-09.
- [x] Given a photo that can't be loaded, then its tile says "Couldn't load this photo" and a tap removes it; Keep keeps the moment without it. Verified: moments-screen tests (the tile, removing it, keeping without it, nothing to keep). Not triggered by hand: the simulator had no photo it couldn't load.
- [x] Given the picker fails, then "Couldn't add the photos. Try again." shows under the card. Verified: moments-screen test; manual check with the camera on the simulator, which has none, 2026-12-09.
- [x] The library picker is asked for the original files (`quality: 1`). Verified: moments-screen test.
- [x] The upload copy is always a new JPEG encode from the original, whatever its format, never the original file. Verified by a photo-transfer test; the proof that no EXIF leaves the phone is the real-object check in spec 006. Spec 006 records the real-object check of 2026-12-09.
- [x] Manual check on a simulator: HEIC, a PNG screenshot, a DNG and a JPEG with GPS each show in the card and the timeline, and each upload copy is a JPEG with no EXIF. Verified: 2026-12-09, HEIC, the PNG screenshot, the LG DNG and the JPEG with GPS showed in the card, the timeline and the viewer; exiftool on their uploaded copies found JPEGs bounded to 2048 with no GPS, make, model or date taken.
- [x] Manual check on a simulator: picking 10 large photos shows the preparing tile, then the placeholders filling in, with Keep disabled until they're ready. Verified: 2026-12-09.

## Out of scope

- Making thumbnails load faster (now most of the wait).
- Apple ProRAW checked on a real ProRAW photo: the DNG checked is a phone DNG (DNG 1.4), not ProRAW.
- Videos and Live Photo motion: only still images are picked, as before.

## Open questions

None.
