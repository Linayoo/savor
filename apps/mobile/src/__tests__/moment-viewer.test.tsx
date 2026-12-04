import {
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { eq } from "drizzle-orm";
import MomentPhotos from "@/app/moment/[id]";
import { momentPhotos } from "@/db/schema";
import { MomentsProvider } from "@/moments";
import { createTestDb, seedMoments } from "@/test-utils/db";

let mockParams: { id: string; photo?: string } = { id: "" };
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

// Thu 1 Oct 2026, 09:30 UTC (tests run in UTC)
const moment = {
  text: "Ramen with Ana",
  photos: ["1-a.jpg"],
  createdAt: Date.UTC(2026, 9, 1, 9, 30),
};

async function renderViewer(
  seed: Parameters<typeof seedMoments>[1][number],
  { openAt = 0, onItsWay = [] as number[] } = {},
) {
  const db = createTestDb();
  const [stored] = seedMoments(db, [seed]);
  for (const i of onItsWay) {
    db.update(momentPhotos)
      .set({ fileName: null, uploadState: "remote" })
      .where(eq(momentPhotos.id, stored.photos![i].id))
      .run();
  }
  mockParams = { id: stored.id, photo: stored.photos![openAt].id };
  await render(
    <MomentsProvider db={db}>
      <MomentPhotos />
    </MomentsProvider>,
  );
}

describe("Photo viewer caption", () => {
  it("shows 'Kind · date' for a moment with a kind", async () => {
    await renderViewer({ ...moment, kind: "meal" });

    expect(await screen.findByText("Meal · Thu 1 Oct")).toBeOnTheScreen();
  });

  it("shows only the date for a moment without a kind", async () => {
    await renderViewer(moment);

    expect(await screen.findByText("Thu 1 Oct")).toBeOnTheScreen();
  });
});

describe("Photo viewer", () => {
  const walk = {
    text: "Walk",
    photos: ["1-a.jpg", "1-b.jpg", "1-c.jpg"],
    createdAt: Date.UTC(2026, 9, 1, 9, 30),
  };
  const shown = () =>
    screen.container
      .queryAll((node) => node.type === "Image")
      .map((image) => (image.props.source as { uri: string }).uri);

  it("shows the photos that are here, leaving out those on their way", async () => {
    await renderViewer(walk, { onItsWay: [1] });
    // The photos appear once the page and the caption have a size
    const layout = (height: number) => ({
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });
    await fireEvent(screen.getByTestId("viewer-page"), "layout", layout(700));
    await fireEvent(screen.getByTestId("viewer-caption"), "layout", layout(82));
    await fireEvent(screen.getByTestId("viewer-text"), "layout", layout(26));

    expect(shown()).toEqual([
      expect.stringMatching(/photos\/1-a\.jpg$/),
      expect.stringMatching(/photos\/1-c\.jpg$/),
    ]);
  });
});

// Issue #8: a long text used to shrink the photo to a thumbnail. The photo
// now keeps the height it has today with a one-line caption, and the page
// scrolls to the rest of the text.
describe("Photo viewer layout", () => {
  const line = 26;
  const dateBlock = 16 + 18 + 16; // padding, the date line, the bottom padding
  // A caption's height with this many lines of text, as iOS lays it out
  const caption = (lines: number) =>
    lines === 0 ? dateBlock : dateBlock + 6 + lines * line;
  const shortText = "Ramen with Ana";
  const longText = Array.from(
    { length: 8 },
    (_, i) =>
      `Paragraph ${i + 1}: fog on the lake, ramen with Ana, a slow walk home.`,
  ).join("\n\n");

  // What iOS reports once the page, the caption and its text are laid out
  async function layOut(viewport: number, lines: number) {
    const event = (height: number) => ({
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });
    await fireEvent(
      screen.getByTestId("viewer-page"),
      "layout",
      event(viewport),
    );
    await fireEvent(
      screen.getByTestId("viewer-caption"),
      "layout",
      event(caption(lines)),
    );
    if (lines > 0) {
      await fireEvent(
        screen.getByTestId("viewer-text"),
        "layout",
        event(lines * line),
      );
    }
  }

  const photoHeight = () => {
    const [image] = screen.container.queryAll((node) => node.type === "Image");
    return StyleSheet.flatten(image.props.style).height as number;
  };

  // The page under the close button: iPhone SE and a large iPhone
  describe.each([
    ["iPhone SE", 603],
    ["a large iPhone", 749],
  ])("on %s", (_, viewport) => {
    // Compared through the height a one-line caption leaves, in two renders
    it.each([
      ["a short text", shortText, 1],
      ["a long text", longText, 24],
    ])("gives the photo the same height with %s", async (_, text, lines) => {
      await renderViewer({ ...moment, text });
      await layOut(viewport, lines);

      expect(photoHeight()).toBe(viewport - caption(1));
    });

    it("shows a short caption exactly as before: photo and caption fill the page", async () => {
      await renderViewer({ ...moment, text: shortText });
      await layOut(viewport, 1);

      expect(photoHeight() + caption(1)).toBe(viewport);
    });

    it("keeps the larger photo for a moment without text", async () => {
      await renderViewer({ ...moment, text: "" });
      await layOut(viewport, 0);

      expect(photoHeight()).toBe(viewport - caption(0));
    });

    it("puts a long text on the page, which scrolls vertically to reach it", async () => {
      await renderViewer({ ...moment, text: longText });
      await layOut(viewport, 24);

      const page = screen.getByTestId("viewer-page");
      expect(page.type).toBe("RCTScrollView");
      expect(page.props.horizontal).toBeFalsy();
      expect(within(page).getByText(longText)).toBeOnTheScreen();
      expect(photoHeight() + caption(24)).toBeGreaterThan(viewport);
    });
  });

  it("keeps swiping between photos horizontal, apart from the vertical page", async () => {
    await renderViewer({
      ...moment,
      photos: ["1-a.jpg", "1-b.jpg"],
      text: longText,
    });
    await layOut(603, 24);

    const pager = screen.getByTestId("viewer-photos");
    expect(pager.props.horizontal).toBe(true);
    expect(pager.props.pagingEnabled).toBe(true);
    // Each scroll view keeps to its own direction once a drag starts
    expect(screen.getByTestId("viewer-page").props.directionalLockEnabled).toBe(
      true,
    );
  });

  it("doesn't bounce a page that fits", async () => {
    await renderViewer({ ...moment, text: shortText });
    await layOut(603, 1);

    expect(screen.getByTestId("viewer-page").props.alwaysBounceVertical).toBe(
      false,
    );
  });
});
