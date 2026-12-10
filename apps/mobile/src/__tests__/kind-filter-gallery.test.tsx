import {
  act,
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import Gallery from "@/app/(tabs)/gallery";
import Index from "@/app/(tabs)/index";
import type { AppDb } from "@/db/types";
import type { MomentKind } from "@/kinds";
import { MomentsProvider, useMoments } from "@/moments";
import { createTestDb, seedMoments } from "@/test-utils/db";

// Filtering the gallery by kind (spec 013)

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
// Keeps the picked photo's file name instead of copying the file
jest.mock("@/photos", () => ({
  ...jest.requireActual("@/photos"),
  savePhoto: (uri: string) => uri.split("/").pop(),
}));

const day = (d: number) => Date.UTC(2026, 10, d, 12);
type Seed = {
  text: string;
  kind?: MomentKind;
  photos?: string[];
  createdAt: number;
};
const seeds: Seed[] = [
  {
    text: "Fog over the lake",
    kind: "nature",
    photos: ["n1.jpg"],
    createdAt: day(1),
  },
  {
    text: "Ramen with Ana",
    kind: "meal",
    photos: ["m1.jpg", "m2.jpg"],
    createdAt: day(2),
  },
  { text: "First snow", kind: "nature", photos: ["n2.jpg"], createdAt: day(3) },
  { text: "A quiet evening", photos: ["q1.jpg"], createdAt: day(4) },
  // A kind with no photos isn't offered
  { text: "Past Lives again", kind: "film", createdAt: day(5) },
];

let db: AppDb;
let app: { moments?: ReturnType<typeof useMoments> };

async function renderGallery(stored: Seed[] = seeds, withTimeline = false) {
  const probed: typeof app = {};
  function Probe() {
    probed.moments = useMoments();
    return null;
  }
  app = probed;
  db = createTestDb();
  seedMoments(db, stored);
  await render(
    <MomentsProvider db={db}>
      <Probe />
      <Gallery />
      {withTimeline ? <Index /> : null}
    </MomentsProvider>,
  );
  return userEvent.setup();
}

const row = () => screen.queryByTestId("gallery-kinds");
const kindButton = (name: string) => screen.getByRole("button", { name });
// The photos shown, by their file names, newest moment first
const shownPhotos = () =>
  screen
    .getByTestId("gallery-photos")
    .queryAll((node) => node.type === "Image")
    .map((image) =>
      (image.props.source as { uri: string }).uri.split("/").pop(),
    );

describe("Filtering the gallery by kind", () => {
  it("offers only the kinds with photos, the sparkle included, in the card's order", async () => {
    await renderGallery();

    expect(
      within(row()!)
        .getAllByRole("button")
        .map((b) => b.props.accessibilityLabel),
    ).toEqual(["Meal photos", "Nature photos", "Photos without a kind"]);
  });

  it.each([
    ["one kind", [seeds[0], seeds[2], seeds[4]]],
    ["no photos", [seeds[4]]],
  ])("hides the row with photos of %s", async (_, stored) => {
    await renderGallery(stored);

    expect(row()).not.toBeOnTheScreen();
  });

  it("shows only the tapped kind's photos, highlighted, and all again on a second tap", async () => {
    const user = await renderGallery();

    await user.press(kindButton("Nature photos"));

    expect(shownPhotos()).toEqual(["n2.jpg", "n1.jpg"]);
    expect(kindButton("Nature photos")).toBeSelected();
    expect(kindButton("Meal photos")).not.toBeSelected();

    await user.press(kindButton("Nature photos"));

    expect(shownPhotos()).toHaveLength(5);
    expect(kindButton("Nature photos")).not.toBeSelected();
  });

  it("shows the photos of moments without a kind from the sparkle", async () => {
    const user = await renderGallery();

    await user.press(kindButton("Photos without a kind"));

    expect(shownPhotos()).toEqual(["q1.jpg"]);
  });

  it("clears when the selected kind's photos are gone", async () => {
    const user = await renderGallery();
    await user.press(kindButton("Photos without a kind"));

    const quiet = app.moments!.moments.find(
      (m) => m.text === "A quiet evening",
    )!;
    await act(async () => app.moments!.deleteMoment(quiet.id));

    expect(row()).toBeOnTheScreen();
    expect(kindButton("Nature photos")).not.toBeSelected();
    expect(shownPhotos()).toHaveLength(4);
  });

  it("clears when the row hides, so a filter is never on without its circle", async () => {
    const user = await renderGallery([seeds[0], seeds[1]]);
    await user.press(kindButton("Nature photos"));

    const ramen = app.moments!.moments.find(
      (m) => m.text === "Ramen with Ana",
    )!;
    await act(async () => app.moments!.deleteMoment(ramen.id));
    expect(row()).not.toBeOnTheScreen();

    await act(async () => app.moments!.addMoment("Tacos", ["t1.jpg"], "meal"));

    expect(row()).toBeOnTheScreen();
    expect(kindButton("Nature photos")).not.toBeSelected();
    expect(shownPhotos()).toHaveLength(2);
  });

  it("is separate from the timeline's filter", async () => {
    const user = await renderGallery(seeds, true);

    await user.press(kindButton("Meal photos"));

    expect(screen.queryByTestId("kind-filter-line")).not.toBeOnTheScreen();
    expect(
      within(screen.getByTestId("timeline")).getByText("Fog over the lake"),
    ).toBeOnTheScreen();

    await user.press(kindButton("Meal photos"));
    const firstSnowRow = within(screen.getByTestId("timeline")).getByText(
      "First snow",
    );
    expect(firstSnowRow).toBeOnTheScreen();
    await user.press(
      screen.getAllByRole("button", { name: "Show only Nature moments" })[0],
    );

    expect(screen.getByTestId("kind-filter-line")).toBeOnTheScreen();
    expect(shownPhotos()).toHaveLength(5);
    expect(kindButton("Nature photos")).not.toBeSelected();
  });
});
