# 013: Filter by kind

Status: done

## Problem

As moments add up, the timeline and the gallery become one long list. People who want to look back at a kind of moment, every film or every walk in nature, have to scroll through everything. This spec lets a person show only the moments of one kind, in the timeline and in the gallery, with one tap and one tap back.

## Principles

- Filtering is a way of looking back, not a tool to manage. One kind at a time, no filter panel, no combinations, no settings.
- It never hides that it is on. A filtered list always says so, and one tap shows everything again.
- Keeping a moment always shows the moment just kept.
- Nothing about the filter is saved, synced or sent anywhere. It is gone when the app restarts.

## Behavior

### Timeline

1. Tapping the kind circle of a moment in the timeline filters the timeline to that kind. The moment without a kind (the sparkle) filters to moments without a kind, which includes moments whose kind this version doesn't know, as they show the sparkle too.
2. While filtered, a quiet line sits between the card and the timeline: the kind's icon and its name ("Nature"), and "Show all" at the right. It shows no number of moments: nothing in Savor counts.
3. Tapping "Show all", or the same kind circle again, clears the filter.
4. Tapping another moment's kind circle while filtered is not possible: only moments of the filtered kind are shown. To change kind, clear the filter first.
5. The card above works as usual, and stays neutral: it never preselects the filtered kind. If a moment is kept with the filtered kind, it appears at the top of the filtered list. If it is kept with another kind or none, the filter clears, so the moment just kept is visible.
6. Editing a moment's kind while filtered: if it no longer matches, it leaves the filtered list. If the list becomes empty, the filter clears.
7. Deleting the last moment of the filtered kind clears the filter.
8. Moments arriving by sync appear in the filtered list if they match.
9. Pull-to-refresh, opening a moment and the full-screen viewer work as usual. The viewer shows only the moment that was opened, as today.
10. A long press on a kind circle opens the moment's menu, as a long press anywhere on the moment does.

### Gallery

11. Under the gallery's subtitle, a row of kind icons, in the same circles as the card, shows only the kinds that have at least one photo, and the sparkle when moments without a kind have photos. It is hidden when there are photos of fewer than two kinds (counting the sparkle as one).
12. Tapping a kind shows only photos of moments of that kind; its circle is highlighted like a selected kind in the card. Tapping it again shows all photos.
13. The gallery's filter is separate from the timeline's.
14. If photos of the selected kind disappear (deleted, or the kind edited), or the row hides, the filter clears, so a filter is never on without its highlighted circle.

### Both

15. The filter clears when the app is restarted. It stays while switching tabs.
16. VoiceOver: a timeline kind circle reads "Show only Nature moments" (or "Show all moments" while filtered); the filter line reads "Showing Nature moments. Show all"; gallery kind icons read "Nature photos", selected or not selected.

## Phone

- No data model change, no migration, no API change.
- No query changes: the moments provider already holds every moment and its photos in memory, for both the timeline and the gallery. Both filter that list with one filter function (`matchesKind` in `kinds.ts`), which treats an unknown kind as no kind, like the icon. Moments arriving by sync are in the list, so they appear when they match.
- No index. Measured on 2026-12-10 with 1,900 live moments and 2,495 photos (better-sqlite3): loading everything, as today, 3.4 ms; filtering the loaded list 0.02 ms; an SQL `kind = ?` query 0.22 ms without a new index and 0.06 ms with `moments(kind, created_at) WHERE deleted_at IS NULL`. The filtered list re-rendering is what could be noticed, which the simulator criterion checks.
- The filter state lives in the screen's state, not in the database or `app_meta`.

## Acceptance criteria

Timeline

- [x] Given moments of several kinds, when I tap a Nature moment's kind circle, then only Nature moments show, with the line "Nature" and "Show all", and no number. Verified: kind-filter-timeline tests; manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given the sparkle on a moment without a kind, when I tap it, then only moments without a kind show. Verified: kind-filter-timeline tests, including a kind this version doesn't know; manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a filtered timeline, when I tap "Show all" or the same kind circle, then all moments show again. Verified: kind-filter-timeline tests; manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a Nature filter, when I keep a Nature moment, then it appears at the top of the filtered list. Verified: kind-filter-timeline tests; manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a Nature filter, when I keep a moment of another kind or none, then the filter clears and the new moment is at the top. Verified: kind-filter-timeline tests (another kind, no kind, card not preselected); manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a filtered timeline, when I edit a moment's kind away or delete the last one of that kind, then it leaves the list, and an empty list clears the filter. Verified: kind-filter-timeline tests (edited away with others left, last one edited away, last one deleted); manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a filter, when a matching moment arrives by sync, then it appears in the list. Verified: kind-filter-timeline tests, with a matching and a non-matching moment from another device.
- [x] Given a moment, when I long-press its kind circle, then its menu opens, as before. Verified: kind-filter-timeline tests; manual check on an iPhone SE and a large simulator, 2026-12-10.

Gallery

- [x] The kind row shows only kinds with photos, the sparkle included, and is hidden with photos of fewer than two kinds. Verified: kind-filter-gallery tests (the card's order, the sparkle last; hidden with one kind or no photos); manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Given a selected kind, when its photos disappear or the row hides, then the filter clears. Verified: kind-filter-gallery tests (photos deleted; the row hiding, then showing again with nothing selected).
- [x] Tapping a kind shows only that kind's photos; tapping it again shows all. Verified: kind-filter-gallery tests; manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] The gallery and timeline filters don't affect each other. Verified: kind-filter-gallery tests, with both screens mounted; manual check on an iPhone SE and a large simulator, 2026-12-10.

Both

- [x] The filter survives switching tabs and clears on restart. Verified: kind-filter-timeline tests (kept while the screen stays mounted, as tabs do); manual check on an iPhone SE and a large simulator, 2026-12-10. Clearing on restart follows from the filter living only in screen state, never stored.
- [x] VoiceOver reads the labels above. Verified: the timeline and gallery tests check each accessible name and the gallery's selected state. Not checked with VoiceOver by hand.

Quality

- [x] Phone tests for each behavior above, on better-sqlite3 as usual. Verified: kinds, kind-filter-timeline and kind-filter-gallery tests.
- [x] Mutation check: removing the kind condition from the filter function, or the "clear when the kept moment doesn't match" rule, makes a test fail. Verified: making `matchesKind` always true failed 10 tests; removing the rule that clears the filter after keeping a moment of another kind failed 2.
- [x] A timeline of 2,000 moments filters without a visible delay on the iPhone SE simulator. Verified on 2026-12-10 on a temporary, signed-out iPhone SE (3rd generation) simulator with 2,000 seeded moments and 2,446 photo rows, its database backed up and restored afterwards (same SHA-256), then deleted. From the filter changing to the next frame, in the development build served by Metro: Nature (280 shown) 81 to 105 ms, the sparkle (248 shown) 85 ms, Show all (2,000) 74 to 89 ms. In the manual check the filter felt immediate, so rows aren't memoized.
- [x] `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass, and the iOS export passes. Verified on 2026-12-10, with the iOS export.

Manual (iPhone SE and a large simulator)

- [x] Filter, keep, edit, delete and clear in the timeline, as in the criteria. Verified: manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] Filter the gallery, open a photo, close it, and clear. Verified: manual check on an iPhone SE and a large simulator, 2026-12-10.
- [x] The filter line and the kind row look quiet next to the card and the title, on both sizes. Verified: manual check on an iPhone SE and a large simulator, 2026-12-10.

## Out of scope

- Filtering by date, or jumping to a month
- Several kinds at once, or combining kind and date
- Search by text (or by meaning)
- Remembering the filter across restarts
- Filtering the Letters tab

## Open questions

- None. The plan reports the query timing and whether the index is needed.
