import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking, Platform } from "react-native";
import { AccountProvider } from "@/account";
import Account from "@/app/account/index";
import { createTestDb } from "@/test-utils/db";
import { fakeAuth } from "@/test-utils/fake-auth";

// A quiet line on the Account screen that opens a mail draft (spec 012)

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/auth/auth", () => ({}));
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "1.1.1" } },
}));

const ana = {
  email: "ana@example.com",
  password: "Ramen with Ana 2026",
  userId: "sub-ana",
};

async function renderAccount(signedIn: boolean) {
  const auth = fakeAuth({
    users: [ana],
    signedIn: signedIn ? { userId: ana.userId, email: ana.email } : null,
  });
  await render(
    <AccountProvider db={createTestDb()} auth={auth}>
      <Account />
    </AccountProvider>,
  );
  return userEvent.setup();
}

const sendFeedback = () =>
  screen.findByRole("button", { name: "Send feedback" });

let openURL: jest.SpyInstance;
beforeEach(() => {
  openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

describe("Send feedback", () => {
  it.each([
    ["signed in", true],
    ["signed out", false],
  ])("is offered %s", async (_, signedIn) => {
    await renderAccount(signedIn);

    expect(await sendFeedback()).toBeOnTheScreen();
  });

  it("opens a mail draft with the subject and the versions, and nothing else", async () => {
    const user = await renderAccount(true);

    await user.press(await sendFeedback());

    expect(openURL).toHaveBeenCalledTimes(1);
    const url = new URL(openURL.mock.calls[0][0]);
    expect(url.protocol).toBe("mailto:");
    expect(url.pathname).toBe("miri.yoo.dev@gmail.com");
    expect([...url.searchParams.keys()]).toEqual(["subject", "body"]);
    expect(url.searchParams.get("subject")).toBe("Savor feedback");
    expect(url.searchParams.get("body")).toBe(
      `\n\nSavor 1.1.1\niOS ${Platform.Version}`,
    );
    // Encoded for a mail URL: spaces as %20, never +
    expect(openURL.mock.calls[0][0]).not.toContain("+");
    expect(openURL.mock.calls[0][0]).not.toContain(ana.email);
  });

  it("shows the address to copy when no mail app can open the draft", async () => {
    openURL.mockRejectedValue(new Error("Unable to open URL: mailto:"));
    const user = await renderAccount(false);

    await user.press(await sendFeedback());

    const address = await screen.findByText("Write to miri.yoo.dev@gmail.com");
    expect(address).toHaveProp("selectable", true);
  });

  it("doesn't show the address while the draft opens", async () => {
    const user = await renderAccount(false);

    await user.press(await sendFeedback());

    expect(
      screen.queryByText("Write to miri.yoo.dev@gmail.com"),
    ).not.toBeOnTheScreen();
  });
});
