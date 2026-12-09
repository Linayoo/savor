import { act, render, screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccountProvider, useAccount } from "@/account";
import Index from "@/app/(tabs)/index";
import { MomentsProvider } from "@/moments";
import { createTestDb } from "@/test-utils/db";
import { fakeAuth } from "@/test-utils/fake-auth";

// The account button in the Moments header shows whether I'm signed in
// (spec 005, behavior 1)

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/auth/auth", () => ({}));

const ana = {
  email: "ana@example.com",
  password: "Ramen with Ana 2026",
  userId: "sub-ana",
};

async function renderTimeline(
  signedIn: { userId: string; email: string } | null,
) {
  const db = createTestDb();
  const auth = fakeAuth({ users: [ana], signedIn });
  const account: { current?: ReturnType<typeof useAccount> } = {};
  function Probe() {
    account.current = useAccount();
    return null;
  }
  await render(
    <AccountProvider db={db} auth={auth}>
      <MomentsProvider db={db}>
        <Probe />
        <Index />
      </MomentsProvider>
    </AccountProvider>,
  );
  return { account, user: userEvent.setup() };
}

describe("Account button", () => {
  it("shows the outline icon when signed out", async () => {
    await renderTimeline(null);

    const button = await screen.findByLabelText("Account, signed out");
    expect(button).toBeOnTheScreen();
    expect(screen.getByTestId("icon-person-circle-outline")).toBeOnTheScreen();
    expect(screen.queryByTestId("account-initial")).not.toBeOnTheScreen();
  });

  it("shows the email's first letter in a circle when signed in", async () => {
    await renderTimeline({ userId: ana.userId, email: ana.email });

    expect(
      await screen.findByLabelText("Account, signed in"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("account-initial")).toHaveTextContent("A");
    expect(
      screen.queryByTestId("icon-person-circle-outline"),
    ).not.toBeOnTheScreen();
  });

  it.each([
    ["ben@example.com", "B"],
    ["2026.ana@example.com", "2"],
  ])("shows %s as %s", async (email, letter) => {
    await renderTimeline({ userId: "sub-x", email });

    expect(await screen.findByTestId("account-initial")).toHaveTextContent(
      letter,
    );
  });

  it("goes back to the outline icon after signing out", async () => {
    const { account } = await renderTimeline({
      userId: ana.userId,
      email: ana.email,
    });
    await screen.findByTestId("account-initial");

    await act(() => account.current!.signOut());

    expect(
      await screen.findByLabelText("Account, signed out"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("account-initial")).not.toBeOnTheScreen();
  });

  it("opens the Account screen, signed in or out", async () => {
    const { user } = await renderTimeline({
      userId: ana.userId,
      email: ana.email,
    });

    await user.press(await screen.findByLabelText("Account, signed in"));

    expect(router.push).toHaveBeenCalledWith("/account");
  });
});
