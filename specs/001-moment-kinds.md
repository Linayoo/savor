# 001: Moment kinds

Status: done

## Problem

All moments look the same in the timeline, so a meal, a film and a walk are hard to tell apart when looking back. A small, optional kind with an icon gives each moment a visual anchor without adding effort to keeping one.

## Behavior

1. The card at the top of the Moments screen shows a row of kind chips, one icon per kind, below the text and draft photos.
2. Tapping a chip selects it. Tapping the selected chip again unselects it. Only one kind can be selected.
3. Choosing a kind is optional. Keep works the same with or without one.
4. After Keep, the selected kind is cleared along with the text and photos.
5. In the timeline, each moment shows a round icon on its left: the kind's icon, or a sparkle when the moment has no kind.
6. The line above the moment's text reads "Meal · Thu 1 Oct" when it has a kind, and just the date when it doesn't.
7. The long-press menu option "Edit words" is renamed "Edit moment". Editing loads the moment's text and kind into the card, and Save updates both. Cancel restores an empty card with no kind selected.
8. The full-screen photo viewer shows the same "Kind · date" line in its caption. The photo keeps the height it has with a one-line caption however long the text is (a moment without text keeps its larger photo), and the page scrolls vertically to the rest of the text; swiping between photos stays horizontal (added after TestFlight, #8).
9. Moments kept before this feature have no kind and keep working unchanged.
10. The card stays above the keyboard while typing, when keeping or editing a moment. The text field grows to about five lines, then the text scrolls inside it, so Keep or Save stays visible. Tapping outside the field, dragging the timeline, or tapping Done on the bar above the iOS keyboard closes the keyboard (added after TestFlight, #3).
11. Keeping or saving trims whitespace and blank lines at both ends of the text and turns 3 or more line breaks in a row into 2. Text of only whitespace counts as empty, so a moment without photos can't be kept or saved with it. Moments saved before this keep their text as it was (added after TestFlight, #6).
12. After Keep, Save or Cancel, the card starts a new, empty text field at its empty height. A late change from the old field, such as iOS committing an autocorrection as it loses focus, doesn't bring the text back (added after the App Store, #4 and #5).

## Kinds

| Key     | Label   | Ionicons icon               |
| ------- | ------- | --------------------------- |
| meal    | Meal    | restaurant-outline          |
| film    | Film    | film-outline                |
| book    | Book    | book-outline                |
| nature  | Nature  | leaf-outline                |
| friends | Friends | people-outline              |
| body    | Body    | body-outline                |
| phrase  | Phrase  | chatbubble-ellipses-outline |
| (none)  | –       | sparkles-outline            |

## Data model

`Moment` gets an optional field:

```ts
kind?: MomentKind; // "meal" | "film" | "book" | "nature" | "friends" | "body" | "phrase"
```

No storage migration: stored moments without `kind` stay valid.

Kinds are defined in one file, `apps/mobile/src/kinds.ts`, which exports the kinds map, the `MomentKind` type, the ordered kind list, a helper returning a moment's icon, and a helper returning the "Kind · date" line. Icon names are type-checked against Ionicons.

The moments context changes:

- `addMoment(text, tempPhotos, kind?)`
- `updateMoment(id, text, kind?)` (passing no kind clears it)

## API

None. Moments are still stored only on the phone.

## UI notes

- Chips: 36×36 circles, 1px border `#E6DCCB`, icon `#6B6158`. Selected: background `#EFE3D2`, border and icon `#A5532F`.
- Timeline icon: 40×40 circle, background `#EFE3D2`, icon `#8A5A3C`, left of the moment body with a 14px gap.
- Timeline photos shrink from 100 to 88 so three still fit beside the icon.
- Chips have an accessibility label (the kind's label) and selected state.

## Acceptance criteria

- [x] Given no kind is selected, when I tap the Film chip, then it is shown as selected.
- [x] Given Film is selected, when I tap Film again, then no kind is selected.
- [x] Given Film is selected, when I tap Meal, then only Meal is selected.
- [x] Given I keep a moment with Meal selected, then the timeline shows the meal icon and "Meal · <date>", and the card is cleared with no kind selected.
- [x] Given I keep a moment with no kind, then the timeline shows the sparkle icon and only the date.
- [x] Given a moment stored before this feature (no `kind`), when the app loads, then it shows the sparkle icon and only the date.
- [x] Given I edit a moment and pick Book, when I tap Save, then the moment shows the book icon and "Book · <date>", with its text and photos unchanged.
- [x] Given I edit a moment that has a kind and unselect it, when I tap Save, then the moment has no kind.
- [x] Given a moment with a kind, when I open one of its photos, then the viewer caption shows "Kind · <date>".
- [x] Given a moment with a long text, when I open one of its photos, then the photo has the same height as with a one-line caption, and the page scrolls to the rest of the text. Verified: moment-viewer tests, for iPhone SE and large screen heights; manual check on an iPhone SE and a large simulator, with portrait and landscape photos, on 2026-12-04.
- [x] Given a long moment in the card, then the text field stops growing at about five lines and the text scrolls inside it.
- [x] Given the keyboard is open, when I tap the card's empty space or the header, drag the timeline, or tap Done on the iOS bar, then the keyboard closes; tapping a chip leaves it open. The same holds while editing.
- [x] Given text with spaces or blank lines at either end, or 3 or more line breaks in a row, when I keep or save it, then it's stored trimmed, with at most one blank line between paragraphs; text of only whitespace isn't kept. Verified: moment-text and moments-screen tests; manual check on a simulator on 2026-12-04.
- [x] Given I typed a long moment, or a word iOS is about to autocorrect, when I tap Keep, Save or Cancel, then the field is empty at its empty height and stays empty. Verified: moments-screen tests; manual check on a simulator on 2026-12-04, where the autocorrect case was never reproduced, so it's confirmed only once 1.1.1 runs on an iPhone.
- [x] Given the on-screen keyboard is open on a small and a regular iPhone, with and without draft photos, then the card, the line being typed and Keep (or Save) stay visible above it, with no gap below the card.
- [x] Unit tests cover the kinds helpers and the context's add and update behavior with and without a kind.
- [x] A component test covers chip select, unselect and switch.
- [x] `pnpm typecheck`, `pnpm lint` and `pnpm test` pass, with jest-expo replacing the "no tests yet" placeholder.

## Out of scope

- Filtering or grouping moments by kind
- Custom or user-defined kinds
- AI-suggested kinds (planned for the enrichment agent, M4)
- Validating stored moments with Zod and moving the schema to packages/shared (M2)
- Gallery word tiles for moments without photos

## Open questions

None.
