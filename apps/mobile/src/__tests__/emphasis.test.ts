import { emphasisSegments } from "@/letters/emphasis";

// Letters written with Markdown emphasis (issue #7): only *text* becomes
// italics; everything else stays as written
describe("emphasisSegments", () => {
  const plain = (text: string) => ({ text, italic: false });
  const italic = (text: string) => ({ text, italic: true });

  it("leaves text without asterisks as one plain segment", () => {
    expect(emphasisSegments("Fog on the lake.")).toEqual([
      plain("Fog on the lake."),
    ]);
  });

  it("turns *text* into italics, without the asterisks", () => {
    expect(
      emphasisSegments("Fog, and then *If you are living for goals…* again."),
    ).toEqual([
      plain("Fog, and then "),
      italic("If you are living for goals…"),
      plain(" again."),
    ]);
  });

  it("takes a whole paragraph in asterisks", () => {
    expect(emphasisSegments("*If you are living for goals…*")).toEqual([
      italic("If you are living for goals…"),
    ]);
  });

  it("shows **text** as italics too", () => {
    expect(emphasisSegments("A **slow** morning")).toEqual([
      plain("A "),
      italic("slow"),
      plain(" morning"),
    ]);
  });

  it("finds more than one", () => {
    expect(emphasisSegments("*Ramen* and *fog*")).toEqual([
      italic("Ramen"),
      plain(" and "),
      italic("fog"),
    ]);
  });

  it.each([
    ["a lone asterisk", "Five * stars"],
    ["asterisks around spaces", "2 * 3 * 4"],
    ["an empty pair", "Nothing ** here"],
    ["a pair that starts with a space", "Not * this*"],
  ])("leaves %s as written", (_, text) => {
    expect(emphasisSegments(text)).toEqual([plain(text)]);
  });
});
