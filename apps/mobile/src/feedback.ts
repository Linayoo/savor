import Constants from "expo-constants";
import { Platform } from "react-native";

// The contact address in docs/privacy.md (spec 012)
export const FEEDBACK_ADDRESS = "miri.yoo.dev@gmail.com";

// A mail draft with the app and iOS versions and nothing else; the person
// writes it and sends it, or not, from their mail app
export function feedbackUrl(): string {
  const body = [
    "",
    "",
    `Savor ${Constants.expoConfig?.version ?? "unknown"}`,
    `iOS ${Platform.Version}`,
  ].join("\n");
  return `mailto:${FEEDBACK_ADDRESS}?subject=${encodeURIComponent("Savor feedback")}&body=${encodeURIComponent(body)}`;
}
