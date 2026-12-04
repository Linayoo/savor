import { normalizeMomentText } from "@/moment-text";

// How a moment's words are kept (issue #6)
describe("normalizeMomentText", () => {
  it.each([
    ["trims spaces at both ends", "  Ramen with Ana  ", "Ramen with Ana"],
    ["trims blank lines at both ends", "\n\n  \nRamen\n \n\n", "Ramen"],
    [
      "keeps one blank line between paragraphs",
      "Ramen\n\nwith Ana",
      "Ramen\n\nwith Ana",
    ],
    ["keeps a single line break", "Ramen\nwith Ana", "Ramen\nwith Ana"],
    [
      "turns 3 or more line breaks into 2",
      "Ramen\n\n\n\n\nwith Ana",
      "Ramen\n\nwith Ana",
    ],
    [
      "counts lines of only spaces as blank",
      "Ramen\n  \n\t\n \nwith Ana",
      "Ramen\n\nwith Ana",
    ],
    [
      "turns Windows line breaks into plain ones",
      "Ramen\r\n\r\n\r\nwith Ana",
      "Ramen\n\nwith Ana",
    ],
    [
      "leaves spaces inside a line alone",
      "Ramen  with   Ana",
      "Ramen  with   Ana",
    ],
    ["makes text of only whitespace empty", " \n\t\n  ", ""],
  ])("%s", (_, typed, kept) => {
    expect(normalizeMomentText(typed)).toBe(kept);
  });
});
