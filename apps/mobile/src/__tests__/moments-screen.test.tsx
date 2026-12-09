import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import { eq } from "drizzle-orm";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ActionSheetIOS, FlatList, Keyboard, StyleSheet } from "react-native";
import Index from "@/app/(tabs)/index";
import { listMoments } from "@/db/moments-store";
import { momentPhotos } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { MomentsProvider } from "@/moments";
import { createTestDb, photosNamed, seedMoments } from "@/test-utils/db";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: async () => ({ granted: true }),
}));
// Keeps the picked photo's file name instead of copying the file
jest.mock("@/photos", () => ({
  ...jest.requireActual("@/photos"),
  savePhoto: (uri: string) => uri.split("/").pop(),
}));

// Thu 1 Oct 2026, 09:30 UTC (tests run in UTC), stored before kinds existed
const oldMoment = {
  text: "Rain on the window",
  photos: ["1-a.jpg"],
  createdAt: Date.UTC(2026, 9, 1, 9, 30),
};

let db: AppDb;

async function renderScreen(stored: Parameters<typeof seedMoments>[1] = []) {
  db = createTestDb();
  seedMoments(db, stored);
  await render(
    <MomentsProvider db={db}>
      <Index />
    </MomentsProvider>,
  );
  return userEvent.setup();
}

// After changing the database underneath the screen
async function renderAgain() {
  await render(
    <MomentsProvider db={db}>
      <Index />
    </MomentsProvider>,
  );
}

let dismissKeyboard: jest.SpyInstance;
let scrollTimeline: jest.SpyInstance;
beforeEach(() => {
  jest.mocked(router.push).mockClear();
  dismissKeyboard = jest.spyOn(Keyboard, "dismiss").mockClear();
  scrollTimeline = jest.spyOn(FlatList.prototype, "scrollToOffset").mockClear();
});

const input = () => screen.getByPlaceholderText("What moved you just now?");
// The nativeID of the InputAccessoryView around a view, which the text field
// names to show it above the keyboard
function accessoryIdOf(view: ReturnType<typeof screen.getByTestId>) {
  let node = view.parent;
  while (node && !node.props.nativeID) node = node.parent;
  return node?.props.nativeID;
}
const chip = (name: string) => screen.getByRole("button", { name });

describe("Moments screen: keeping a moment", () => {
  it("clears the text and the kind after Keep", async () => {
    const user = await renderScreen();

    await user.type(input(), "Ramen with Ana");
    await user.press(chip("Meal"));
    await user.press(screen.getByText("Keep"));

    expect(await screen.findByText("Ramen with Ana")).toBeOnTheScreen();
    expect(input()).toHaveDisplayValue("");
    expect(chip("Meal")).not.toBeSelected();
  });

  it("trims the text and its blank lines before keeping it (#6)", async () => {
    const user = await renderScreen();

    await user.type(input(), "  \n\nRamen\n\n\n\nwith Ana  \n\n");
    await user.press(screen.getByText("Keep"));

    expect(await screen.findByText("Ramen\n\nwith Ana")).toBeOnTheScreen();
    expect(listMoments(db)[0].text).toBe("Ramen\n\nwith Ana");
  });

  it("doesn't keep text of only spaces and blank lines, as if empty (#6)", async () => {
    const user = await renderScreen();

    await user.type(input(), "   \n \n  ");
    await user.press(screen.getByText("Keep"));

    expect(listMoments(db)).toEqual([]);
    expect(dismissKeyboard).not.toHaveBeenCalled();
  });

  it("closes the keyboard and scrolls to the new moment after Keep", async () => {
    const user = await renderScreen([oldMoment]);

    await user.type(input(), "Ramen with Ana");
    await user.press(screen.getByText("Keep"));

    // Newest first, so the new moment is at the top of the timeline
    expect(await screen.findByText("Ramen with Ana")).toBeOnTheScreen();
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(scrollTimeline).toHaveBeenCalledWith(
      expect.objectContaining({ offset: 0 }),
    );
  });

  it("starts a new empty field after Keep, at its empty height (#5)", async () => {
    const user = await renderScreen();
    await user.type(
      input(),
      "Ramen with Ana\nand the long walk home\nin the rain",
    );
    const before = input();

    await user.press(screen.getByText("Keep"));

    expect(input()).not.toBe(before);
    expect(input()).toHaveDisplayValue("");
  });

  it("ignores a late change from the field it kept, such as an autocorrection (#4)", async () => {
    const user = await renderScreen();
    await user.type(input(), "Ramen with Ana");
    const before = input();

    await user.press(screen.getByText("Keep"));
    // iOS commits the pending correction as the old field loses focus
    await act(() => fireEvent.changeText(before, "Ramen with Anna"));

    expect(input()).toHaveDisplayValue("");
    expect(listMoments(db).map((m) => m.text)).toEqual(["Ramen with Ana"]);
  });

  it("takes typing in the new field after Keep", async () => {
    const user = await renderScreen();
    await user.type(input(), "Ramen with Ana");
    await user.press(screen.getByText("Keep"));

    await user.type(input(), "Rain on the window");
    await user.press(screen.getByText("Keep"));

    expect(
      listMoments(db)
        .map((m) => m.text)
        .sort(),
    ).toEqual(["Rain on the window", "Ramen with Ana"]);
  });

  it("keeps the same field when there's nothing to keep", async () => {
    const user = await renderScreen();
    const before = input();

    await user.press(screen.getByText("Keep"));

    expect(input()).toBe(before);
  });

  it("leaves the keyboard and the timeline alone when there's nothing to keep", async () => {
    const user = await renderScreen([oldMoment]);

    await user.press(screen.getByText("Keep"));

    expect(dismissKeyboard).not.toHaveBeenCalled();
    expect(scrollTimeline).not.toHaveBeenCalled();
  });
});

describe("Moments screen: the keyboard", () => {
  it("caps the text field's height, so long text scrolls inside it", async () => {
    await renderScreen();

    expect(
      StyleSheet.flatten(input().props.style).maxHeight,
    ).toBeLessThanOrEqual(160);
  });

  it("closes the keyboard on a tap in the card's empty space or the header", async () => {
    const user = await renderScreen();

    await user.press(screen.getByTestId("card"));
    expect(dismissKeyboard).toHaveBeenCalledTimes(1);
    await user.press(screen.getByText("Savor"));
    expect(dismissKeyboard).toHaveBeenCalledTimes(2);
  });

  it("keeps the keyboard open when a chip is tapped", async () => {
    const user = await renderScreen();

    await user.press(chip("Meal"));

    expect(dismissKeyboard).not.toHaveBeenCalled();
  });

  it("closes the keyboard when the timeline is dragged", async () => {
    await renderScreen([oldMoment]);

    expect(screen.getByTestId("timeline").props.keyboardDismissMode).toBe(
      "on-drag",
    );
  });

  it("shows a Done bar above the keyboard on iOS, which closes it", async () => {
    const user = await renderScreen();

    const bar = screen.getByTestId("done-bar");
    expect(input().props.inputAccessoryViewID).toBe(accessoryIdOf(bar));
    await user.press(within(bar).getByRole("button", { name: "Done" }));

    expect(dismissKeyboard).toHaveBeenCalled();
  });
});

describe("Moments screen: adding photos", () => {
  // The camera button opens the iOS action sheet; the test picks the option
  let option = 0;
  beforeEach(() => {
    jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation((_options, callback) => callback(option));
  });

  const asset = (id: string, assetId: string | null = id) => ({
    uri: `file:///tmp/picker/${id}.jpg`,
    assetId,
    width: 1,
    height: 1,
  });

  // Thumbnails load on the phone; here each one is told it has
  const loadThumbnails = async () => {
    for (const thumbnail of screen.queryAllByTestId("draft-thumbnail")) {
      await act(() => fireEvent(thumbnail, "load"));
    }
  };

  async function chooseFromLibrary(
    user: ReturnType<typeof userEvent.setup>,
    assets: ReturnType<typeof asset>[],
    { load = true } = {},
  ) {
    option = 2;
    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValueOnce({ canceled: false, assets });
    await user.press(screen.getByLabelText("Add photos"));
    if (load) await loadThumbnails();
  }

  async function takePhoto(
    user: ReturnType<typeof userEvent.setup>,
    id: string,
  ) {
    option = 1;
    jest
      .mocked(ImagePicker.launchCameraAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [asset(id, null)] });
    await user.press(screen.getByLabelText("Add photos"));
    await loadThumbnails();
  }

  // The picker stays open until finish() is called with what it returns
  function holdPicker(launch: "launchImageLibraryAsync" | "launchCameraAsync") {
    option = launch === "launchCameraAsync" ? 1 : 2;
    const held: {
      finish: (result: ImagePicker.ImagePickerResult) => void;
      fail: (error: Error) => void;
    } = {
      finish: () => {},
      fail: () => {},
    };
    const launcher =
      launch === "launchCameraAsync"
        ? ImagePicker.launchCameraAsync
        : ImagePicker.launchImageLibraryAsync;
    jest.mocked(launcher).mockReturnValueOnce(
      new Promise((resolve, reject) => {
        held.finish = resolve;
        held.fail = reject;
      }),
    );
    return held;
  }

  const draftPhotos = () => screen.queryAllByLabelText("Remove photo");
  const keepButton = () => screen.getByRole("button", { name: "Keep" });
  const photoButton = () => screen.getByLabelText("Add photos");

  it("ignores library photos already in the draft", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a"), asset("b")]);
    await chooseFromLibrary(user, [asset("b"), asset("c")]);

    expect(draftPhotos()).toHaveLength(3);
    await user.press(screen.getByText("Keep"));
    expect(listMoments(db)[0].photos!.map((p) => p.fileName)).toEqual([
      "a.jpg",
      "b.jpg",
      "c.jpg",
    ]);
  });

  it("adds a photo again after it's removed from the draft", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a"), asset("b")]);
    await user.press(draftPhotos()[1]);
    expect(draftPhotos()).toHaveLength(1);
    await chooseFromLibrary(user, [asset("b")]);

    expect(draftPhotos()).toHaveLength(2);
  });

  it("offers the picker only the room left in the moment", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a"), asset("b"), asset("c")]);
    await chooseFromLibrary(user, []);

    expect(
      jest.mocked(ImagePicker.launchImageLibraryAsync).mock.lastCall?.[0],
    ).toMatchObject({ allowsMultipleSelection: true, selectionLimit: 7 });
  });

  it("keeps at most 10 photos, even if the picker returns more", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(
      user,
      Array.from({ length: 12 }, (_, i) => asset(`p${i}`)),
    );

    expect(draftPhotos()).toHaveLength(10);
  });

  it("disables adding photos at 10, and says why", async () => {
    const user = await renderScreen();
    expect(
      screen.queryByText("A moment holds up to 10 photos."),
    ).not.toBeOnTheScreen();

    await chooseFromLibrary(
      user,
      Array.from({ length: 10 }, (_, i) => asset(`p${i}`)),
    );

    expect(screen.getByLabelText("Add photos")).toBeDisabled();
    expect(
      screen.getByText("A moment holds up to 10 photos."),
    ).toBeOnTheScreen();
    await user.press(draftPhotos()[0]);
    expect(screen.getByLabelText("Add photos")).toBeEnabled();
  });

  it("asks the library picker for the original files, and the camera for a JPEG", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a")]);
    await takePhoto(user, "b");

    expect(
      jest.mocked(ImagePicker.launchImageLibraryAsync).mock.lastCall?.[0],
    ).toMatchObject({ quality: 1 });
    expect(
      jest.mocked(ImagePicker.launchCameraAsync).mock.lastCall?.[0],
    ).toMatchObject({ quality: 0.8 });
  });

  it.each(["launchImageLibraryAsync", "launchCameraAsync"] as const)(
    "shows one preparing tile while %s works, with Keep and the photo button disabled",
    async (launch) => {
      const user = await renderScreen();
      await user.type(input(), "Ramen with Ana");
      const picker = holdPicker(launch);

      await user.press(photoButton());

      expect(await screen.findByText("Preparing photos…")).toBeOnTheScreen();
      expect(screen.getByLabelText("Preparing photos")).toBeOnTheScreen();
      expect(keepButton()).toBeDisabled();
      expect(photoButton()).toBeDisabled();

      await act(async () =>
        picker.finish({ canceled: false, assets: [asset("a")] }),
      );

      expect(screen.queryByText("Preparing photos…")).not.toBeOnTheScreen();
      expect(draftPhotos()).toHaveLength(1);
    },
  );

  it("removes the preparing tile when the picker is cancelled", async () => {
    const user = await renderScreen();
    const picker = holdPicker("launchImageLibraryAsync");
    await user.press(photoButton());

    await act(async () => picker.finish({ canceled: true, assets: null }));

    expect(screen.queryByText("Preparing photos…")).not.toBeOnTheScreen();
    expect(draftPhotos()).toEqual([]);
    expect(keepButton()).toBeEnabled();
    expect(photoButton()).toBeEnabled();
  });

  it("shows a placeholder for each photo until its thumbnail loads, and Keep waits for all", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a"), asset("b")], { load: false });

    expect(draftPhotos()).toHaveLength(2);
    expect(keepButton()).toBeDisabled();
    expect(photoButton()).toBeDisabled();
    const [first, second] = screen.getAllByTestId("draft-thumbnail");
    await act(() => fireEvent(first, "load"));
    expect(keepButton()).toBeDisabled();
    await act(() => fireEvent(second, "load"));
    expect(keepButton()).toBeEnabled();
    expect(photoButton()).toBeEnabled();
  });

  it("says so on the tile of a photo that can't load, and keeps the moment without it", async () => {
    const user = await renderScreen();
    await chooseFromLibrary(user, [asset("a"), asset("b")], { load: false });
    const [first, second] = screen.getAllByTestId("draft-thumbnail");

    await act(() =>
      fireEvent(first, "error", { nativeEvent: { error: "unsupported" } }),
    );
    await act(() => fireEvent(second, "load"));

    expect(screen.getByText("Couldn't load this photo")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Photo couldn't load. Remove photo"),
    ).toBeOnTheScreen();
    expect(keepButton()).toBeEnabled();
    await user.press(keepButton());
    expect(listMoments(db)[0].photos!.map((p) => p.fileName)).toEqual([
      "b.jpg",
    ]);
  });

  it("removes a photo that couldn't load with a tap", async () => {
    const user = await renderScreen();
    await chooseFromLibrary(user, [asset("a")], { load: false });
    await act(() =>
      fireEvent(screen.getByTestId("draft-thumbnail"), "error", {
        nativeEvent: { error: "unsupported" },
      }),
    );

    await user.press(
      screen.getByLabelText("Photo couldn't load. Remove photo"),
    );

    expect(
      screen.queryByText("Couldn't load this photo"),
    ).not.toBeOnTheScreen();
  });

  it("has nothing to keep when the only photo couldn't load and there's no text", async () => {
    const user = await renderScreen();
    await chooseFromLibrary(user, [asset("a")], { load: false });
    await act(() =>
      fireEvent(screen.getByTestId("draft-thumbnail"), "error", {
        nativeEvent: { error: "unsupported" },
      }),
    );

    await user.press(keepButton());

    expect(listMoments(db)).toEqual([]);
    expect(dismissKeyboard).not.toHaveBeenCalled();
  });

  it("says so under the card when the picker fails, until the next pick", async () => {
    const user = await renderScreen();
    const picker = holdPicker("launchImageLibraryAsync");
    await user.press(photoButton());

    await act(async () => picker.fail(new Error("Couldn't read the photo")));

    expect(
      screen.getByText("Couldn't add the photos. Try again."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Preparing photos…")).not.toBeOnTheScreen();
    expect(photoButton()).toBeEnabled();

    await chooseFromLibrary(user, [asset("a")]);

    expect(
      screen.queryByText("Couldn't add the photos. Try again."),
    ).not.toBeOnTheScreen();
  });

  it("adds library photos without an asset id, and every camera photo", async () => {
    const user = await renderScreen();

    await chooseFromLibrary(user, [asset("a", null)]);
    await chooseFromLibrary(user, [asset("b", null)]);
    await takePhoto(user, "c");
    await takePhoto(user, "d");

    expect(draftPhotos()).toHaveLength(4);
  });
});

describe("Moments screen: timeline", () => {
  it("shows the kind's icon and 'Kind · date' for a moment kept with a kind", async () => {
    const user = await renderScreen();

    await user.type(input(), "Ramen with Ana");
    await user.press(chip("Meal"));
    await user.press(screen.getByText("Keep"));

    await screen.findByText("Ramen with Ana");
    const list = within(screen.getByTestId("timeline"));
    expect(list.getByTestId("icon-restaurant-outline")).toBeOnTheScreen();
    expect(list.getByText(/^Meal · \w{3} \d{1,2} \w{3}$/)).toBeOnTheScreen();
  });

  it("shows a sparkle and only the date for a moment kept without a kind", async () => {
    const user = await renderScreen();

    await user.type(input(), "A quiet morning");
    await user.press(screen.getByText("Keep"));

    await screen.findByText("A quiet morning");
    const list = within(screen.getByTestId("timeline"));
    expect(list.getByTestId("icon-sparkles-outline")).toBeOnTheScreen();
    expect(list.getByText(/^\w{3} \d{1,2} \w{3}$/)).toBeOnTheScreen();
  });

  it("shows a sparkle and only the date for a moment stored before kinds", async () => {
    await renderScreen([oldMoment]);

    await screen.findByText("Rain on the window");
    const list = within(screen.getByTestId("timeline"));
    expect(list.getByTestId("icon-sparkles-outline")).toBeOnTheScreen();
    expect(list.getByText("Thu 1 Oct")).toBeOnTheScreen();
  });
});

describe("Moments screen: editing a moment", () => {
  let menuOptions: string[] = [];

  // Long-press opens the iOS action sheet; choose "Edit moment" (index 1)
  beforeEach(() => {
    jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation((options, callback) => {
        menuOptions = options.options;
        callback(1);
      });
  });

  async function startEditing(text: string) {
    const user = userEvent.setup();
    await user.longPress(await screen.findByText(text));
    return user;
  }

  it("calls the menu option 'Edit moment'", async () => {
    await renderScreen([oldMoment]);
    await startEditing("Rain on the window");

    expect(menuOptions).toContain("Edit moment");
    expect(menuOptions).not.toContain("Edit words");
  });

  it("loads the moment's text and kind into the card", async () => {
    await renderScreen([{ ...oldMoment, kind: "nature" }]);
    await startEditing("Rain on the window");

    expect(input()).toHaveDisplayValue("Rain on the window");
    expect(chip("Nature")).toBeSelected();
  });

  it("closes the keyboard after Save, leaving the timeline where it is", async () => {
    await renderScreen([oldMoment]);
    const user = await startEditing("Rain on the window");

    await user.press(screen.getByText("Save"));

    expect(dismissKeyboard).toHaveBeenCalled();
    expect(scrollTimeline).not.toHaveBeenCalled();
  });

  it("saves a new kind, keeping the text and photos", async () => {
    await renderScreen([oldMoment]);
    const user = await startEditing("Rain on the window");

    await user.press(chip("Book"));
    await user.press(screen.getByText("Save"));

    const list = within(screen.getByTestId("timeline"));
    expect(await list.findByText("Book · Thu 1 Oct")).toBeOnTheScreen();
    expect(list.getByTestId("icon-book-outline")).toBeOnTheScreen();
    expect(list.getByText("Rain on the window")).toBeOnTheScreen();
    expect(listMoments(db)).toEqual([
      {
        ...oldMoment,
        id: expect.any(String),
        kind: "book",
        photos: photosNamed("1-a.jpg"),
      },
    ]);
  });

  it("clears the kind when it's unselected before saving", async () => {
    await renderScreen([{ ...oldMoment, kind: "meal" }]);
    const user = await startEditing("Rain on the window");

    await user.press(chip("Meal"));
    await user.press(screen.getByText("Save"));

    const list = within(screen.getByTestId("timeline"));
    expect(await list.findByText("Thu 1 Oct")).toBeOnTheScreen();
    expect(list.getByTestId("icon-sparkles-outline")).toBeOnTheScreen();
    expect(listMoments(db)[0]).not.toHaveProperty("kind");
  });

  it("offers the same Done bar while editing", async () => {
    await renderScreen([oldMoment]);
    const user = await startEditing("Rain on the window");

    const bar = screen.getByTestId("done-bar");
    expect(input().props.inputAccessoryViewID).toBe(accessoryIdOf(bar));
    await user.press(within(bar).getByRole("button", { name: "Done" }));

    expect(dismissKeyboard).toHaveBeenCalled();
    expect(screen.getByText("Save")).toBeOnTheScreen();
  });

  it("trims the text of an edit too (#6)", async () => {
    await renderScreen([oldMoment]);
    const user = await startEditing("Rain on the window");

    await user.clear(input());
    await user.type(input(), "\n Rain on the window\n\n\nat night \n");
    await user.press(screen.getByText("Save"));

    expect(listMoments(db)[0].text).toBe("Rain on the window\n\nat night");
  });

  it("doesn't save an edit of only whitespace for a moment without photos (#6)", async () => {
    await renderScreen([{ text: "Rain on the window", createdAt: 1 }]);
    const user = await startEditing("Rain on the window");

    await user.clear(input());
    await user.type(input(), "  \n  ");
    await user.press(screen.getByText("Save"));

    expect(listMoments(db)[0].text).toBe("Rain on the window");
  });

  it.each(["Save", "Cancel"])(
    "starts a new empty field after %s, ignoring late changes from the old one (#4, #5)",
    async (button) => {
      await renderScreen([oldMoment]);
      const user = await startEditing("Rain on the window");
      const before = input();

      await user.press(screen.getByText(button));
      await act(() => fireEvent.changeText(before, "Rain on the windows"));

      expect(input()).not.toBe(before);
      expect(input()).toHaveDisplayValue("");
      expect(listMoments(db)[0].text).toBe("Rain on the window");
    },
  );

  it("restores an empty card with no kind on Cancel", async () => {
    await renderScreen([{ ...oldMoment, kind: "meal" }]);
    const user = await startEditing("Rain on the window");

    await user.press(screen.getByText("Cancel"));

    expect(input()).toHaveDisplayValue("");
    expect(chip("Meal")).not.toBeSelected();
    expect(screen.getByText("Keep")).toBeOnTheScreen();
  });
});

describe("Moments screen: photos from another device", () => {
  // As a pulled photo is before its file arrives
  const onItsWay = (fileName: string) =>
    db
      .update(momentPhotos)
      .set({ fileName: null, uploadState: "remote" })
      .where(eq(momentPhotos.fileName, fileName))
      .run();

  it("shows a soft tile in place of a photo still on its way, which doesn't open", async () => {
    const user = await renderScreen([
      { ...oldMoment, photos: ["1-a.jpg", "1-b.jpg"] },
    ]);
    onItsWay("1-b.jpg");
    await renderAgain();

    const photos = screen.getAllByLabelText(/^(Open photo|Photo on its way)$/);
    expect(photos.map((p) => p.props.accessibilityLabel)).toEqual([
      "Open photo",
      "Photo on its way",
    ]);
    await user.press(screen.getByLabelText("Photo on its way"));
    expect(router.push).not.toHaveBeenCalled();

    await user.press(screen.getByLabelText("Open photo"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/moment/[id]",
      params: {
        id: listMoments(db)[0].id,
        photo: listMoments(db)[0].photos![0].id,
      },
    });
  });
});

describe("Moments screen: moments kept before trimming", () => {
  it("shows them exactly as they were saved (#6)", async () => {
    await renderScreen([
      { text: "  Rain\n\n\n\non the window ", createdAt: 1 },
    ]);

    expect(listMoments(db)[0].text).toBe("  Rain\n\n\n\non the window ");
  });
});
