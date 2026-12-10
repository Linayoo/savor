import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { randomUUID } from "node:crypto";
import { ActionSheetIOS, Alert } from "react-native";
import { AccountProvider } from "@/account";
import { listMoments } from "@/db/moments-store";
import Index from "@/app/(tabs)/index";
import type { AppDb } from "@/db/types";
import type { MomentKind } from "@/kinds";
import { MomentsProvider } from "@/moments";
import { SyncProvider } from "@/sync-provider";
import { createTestDb, seedMoments } from "@/test-utils/db";
import { fakeAuth } from "@/test-utils/fake-auth";
import { FakePhotoTransfer } from "@/test-utils/fake-photo-transfer";
import { FakeSyncServer } from "@/test-utils/fake-sync-server";

// Filtering the timeline by kind (spec 013)

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/auth/auth", () => ({}));

const day = (d: number) => Date.UTC(2026, 10, d, 12);
const seeds: { text: string; kind?: MomentKind; createdAt: number }[] = [
  { text: "Fog over the lake", kind: "nature", createdAt: day(1) },
  { text: "Ramen with Ana", kind: "meal", createdAt: day(2) },
  { text: "First snow", kind: "nature", createdAt: day(3) },
  { text: "A quiet evening", createdAt: day(4) },
  { text: "Past Lives again", kind: "film", createdAt: day(5) },
];

let db: AppDb;

async function renderTimeline(stored = seeds) {
  db = createTestDb();
  seedMoments(db, stored);
  await render(
    <MomentsProvider db={db}>
      <Index />
    </MomentsProvider>,
  );
  return userEvent.setup();
}

const timeline = () => within(screen.getByTestId("timeline"));
const shownTexts = () =>
  seeds
    .map((s) => s.text)
    .filter((text) => timeline().queryByText(text) !== null);
const idOf = (text: string) => listMoments(db).find((m) => m.text === text)!.id;
const circleOf = (text: string) =>
  within(screen.getByTestId(`moment-${idOf(text)}`)).getByTestId("kind-circle");
// The texts of the timeline's rows, top first
const rowTexts = () =>
  timeline()
    .getAllByTestId(/^moment-/)
    .map(
      (row) =>
        listMoments(db).find((m) => `moment-${m.id}` === row.props.testID)!
          .text,
    );
const filterLine = () => screen.queryByTestId("kind-filter-line");
const input = () => screen.getByPlaceholderText("What moved you just now?");
const chip = (name: string) => screen.getByRole("button", { name });

describe("Filtering the timeline by kind", () => {
  it("shows only the tapped moment's kind, with a quiet line and no number", async () => {
    const user = await renderTimeline();

    await user.press(circleOf("First snow"));

    expect(shownTexts()).toEqual(["Fog over the lake", "First snow"]);
    expect(filterLine()).toHaveTextContent("NatureShow all");
    expect(filterLine()).not.toHaveTextContent(/\\d/);
    expect(
      within(filterLine()!).getByTestId("icon-leaf-outline"),
    ).toBeOnTheScreen();
  });

  it("shows only moments without a kind from the sparkle", async () => {
    const user = await renderTimeline();

    await user.press(circleOf("A quiet evening"));

    expect(shownTexts()).toEqual(["A quiet evening"]);
    expect(filterLine()).toHaveTextContent("Without a kindShow all");
  });

  it("shows a moment with a kind this version doesn't know with the sparkle's moments", async () => {
    const user = await renderTimeline([
      ...seeds,
      {
        text: "A new kind of moment",
        kind: "music" as MomentKind,
        createdAt: day(6),
      },
    ]);

    await user.press(circleOf("A quiet evening"));

    expect(timeline().getByText("A new kind of moment")).toBeOnTheScreen();
    expect(timeline().getByText("A quiet evening")).toBeOnTheScreen();
  });

  it.each([
    [
      "Show all",
      () =>
        screen.getByRole("button", {
          name: "Showing Nature moments. Show all",
        }),
    ],
    ["the same kind circle", () => circleOf("Fog over the lake")],
  ])("shows everything again from %s", async (_, target) => {
    const user = await renderTimeline();
    await user.press(circleOf("First snow"));

    await user.press(target());

    expect(shownTexts()).toHaveLength(seeds.length);
    expect(filterLine()).not.toBeOnTheScreen();
  });

  it("puts a moment kept with the filtered kind at the top of the filtered list, keeping the filter", async () => {
    const user = await renderTimeline();
    await user.press(circleOf("First snow"));

    await user.type(input(), "Moss on the old wall");
    await user.press(chip("Nature"));
    await user.press(screen.getByText("Keep"));

    expect(filterLine()).toBeOnTheScreen();
    expect(rowTexts()[0]).toBe("Moss on the old wall");
    expect(timeline().queryByText("Ramen with Ana")).not.toBeOnTheScreen();
  });

  it.each([
    ["another kind", "Meal"],
    ["no kind", null],
  ])(
    "clears the filter when a moment is kept with %s, showing it at the top",
    async (_, kind) => {
      const user = await renderTimeline();
      await user.press(circleOf("First snow"));

      await user.type(input(), "Dinner on the balcony");
      if (kind) await user.press(chip(kind));
      await user.press(screen.getByText("Keep"));

      expect(filterLine()).not.toBeOnTheScreen();
      expect(rowTexts()[0]).toBe("Dinner on the balcony");
      expect(timeline().getByText("Ramen with Ana")).toBeOnTheScreen();
    },
  );

  it("keeps the card neutral: the filtered kind isn't preselected", async () => {
    const user = await renderTimeline();

    await user.press(circleOf("First snow"));

    expect(chip("Nature")).not.toBeSelected();
  });

  describe("editing and deleting", () => {
    let menuChoice = 1;
    beforeEach(() => {
      jest
        .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
        .mockImplementation((_options, callback) => callback(menuChoice));
      jest
        .spyOn(Alert, "alert")
        .mockImplementation((_title, _message, buttons) =>
          buttons?.find((b) => b.text === "Delete")?.onPress?.(),
        );
    });

    it("drops a moment whose kind is edited away, keeping the filter while others match", async () => {
      const user = await renderTimeline();
      await user.press(circleOf("First snow"));
      menuChoice = 1;

      await user.longPress(timeline().getByText("First snow"));
      await user.press(chip("Nature"));
      await user.press(screen.getByText("Save"));

      expect(shownTexts()).toEqual(["Fog over the lake"]);
      expect(filterLine()).toBeOnTheScreen();
    });

    it("clears the filter when the last moment of the kind is edited away", async () => {
      const user = await renderTimeline();
      await user.press(circleOf("Past Lives again"));
      menuChoice = 1;

      await user.longPress(timeline().getByText("Past Lives again"));
      await user.press(chip("Book"));
      await user.press(screen.getByText("Save"));

      expect(filterLine()).not.toBeOnTheScreen();
      expect(shownTexts()).toHaveLength(seeds.length);
    });

    it("clears the filter when the last moment of the kind is deleted", async () => {
      const user = await renderTimeline();
      await user.press(circleOf("Past Lives again"));
      menuChoice = 2;

      await user.longPress(timeline().getByText("Past Lives again"));

      expect(filterLine()).not.toBeOnTheScreen();
      expect(shownTexts()).toHaveLength(seeds.length - 1);
    });

    it("opens the moment's menu from a long press on its kind circle", async () => {
      const user = await renderTimeline();
      menuChoice = 0;

      await user.longPress(circleOf("Ramen with Ana"));

      expect(ActionSheetIOS.showActionSheetWithOptions).toHaveBeenCalledWith(
        expect.objectContaining({
          options: ["Cancel", "Edit moment", "Delete moment"],
        }),
        expect.any(Function),
      );
      expect(filterLine()).not.toBeOnTheScreen();
    });
  });

  it("reads the circles and the line for VoiceOver", async () => {
    const user = await renderTimeline();

    expect(circleOf("First snow")).toHaveAccessibleName(
      "Show only Nature moments",
    );
    expect(circleOf("A quiet evening")).toHaveAccessibleName(
      "Show only moments without a kind",
    );
    await user.press(circleOf("First snow"));

    expect(circleOf("Fog over the lake")).toHaveAccessibleName(
      "Show all moments",
    );
    expect(
      screen.getByRole("button", { name: "Showing Nature moments. Show all" }),
    ).toBeOnTheScreen();
  });

  it("stays while the screen stays mounted, as when switching tabs", async () => {
    const user = await renderTimeline();
    await user.press(circleOf("First snow"));

    await screen.rerender(
      <MomentsProvider db={db}>
        <Index />
      </MomentsProvider>,
    );

    expect(filterLine()).toBeOnTheScreen();
    expect(shownTexts()).toEqual(["Fog over the lake", "First snow"]);
  });
});

describe("A filtered timeline and sync", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows a matching moment that arrives from another device", async () => {
    const ana = {
      email: "ana@example.com",
      password: "Ramen with Ana 2026",
      userId: "sub-ana",
    };
    db = createTestDb();
    seedMoments(db, seeds);
    const server = new FakeSyncServer();
    let foreground = () => {};
    await render(
      <AccountProvider
        db={db}
        auth={fakeAuth({
          users: [ana],
          signedIn: { userId: ana.userId, email: ana.email },
        })}
      >
        <SyncProvider
          db={db}
          createApi={() => server.api(ana.userId)}
          deleteFiles={jest.fn()}
          transfer={new FakePhotoTransfer(server)}
          subscribeToConnection={() => () => undefined}
          subscribeToForeground={(onActive) => {
            foreground = onActive;
            return () => undefined;
          }}
        >
          <MomentsProvider db={db}>
            <Index />
          </MomentsProvider>
        </SyncProvider>
      </AccountProvider>,
    );
    await act(() => jest.advanceTimersByTimeAsync(100));
    await act(async () => fireEvent.press(circleOf("First snow")));
    server.seed(ana.userId, {
      moments: [
        {
          id: randomUUID(),
          text: "Swans on the lake",
          kind: "nature",
          createdAt: day(6),
          updatedAt: day(6),
          deletedAt: null,
        },
        {
          id: randomUUID(),
          text: "Tacos",
          kind: "meal",
          createdAt: day(7),
          updatedAt: day(7),
          deletedAt: null,
        },
      ],
      photos: [],
    });

    await act(async () => foreground());

    await waitFor(() =>
      expect(timeline().getByText("Swans on the lake")).toBeOnTheScreen(),
    );
    expect(timeline().queryByText("Tacos")).not.toBeOnTheScreen();
    expect(filterLine()).toBeOnTheScreen();
  });
});
