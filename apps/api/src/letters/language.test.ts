import { describe, expect, it } from "vitest";
import { letterLanguage, scriptOf } from "./language";
import type { LetterMoment } from "./prompt";

let day = 0;
const moment = (text: string, createdAt = ++day): LetterMoment => ({
  createdAt,
  kind: null,
  text,
});

describe("scriptOf", () => {
  it.each([
    ["Ramen with Ana", "Latin"],
    ["Туман над озером", "Cyrillic"],
    ["첫눈. 창문에 붙어서 한참 봤다.", "Hangul"],
    // More kanji words than kana ones, still Japanese
    ["今日は友達と映画を見た", "Kana"],
    ["我今天和朋友看了电影", "Han"],
    // Hanja in Korean text
    ["學校 앞에서 친구를 만났다", "Hangul"],
  ])("reads %j as %s", (text, script) => {
    expect(scriptOf(text)).toBe(script);
  });

  it("leaves quoted phrases out, as they keep their own language", () => {
    expect(
      scriptOf('카페 벽에 쓰여 있던 문장: "Slow is smooth, smooth is fast."'),
    ).toBe("Hangul");
    expect(scriptOf("「静かな夜」と書いてあった本")).toBe("Kana");
  });

  it("finds none in a text without words, or in other scripts", () => {
    expect(scriptOf("")).toBeNull();
    expect(scriptOf("12 🌊 !")).toBeNull();
    expect(scriptOf("ฝนตกที่หน้าต่าง")).toBeNull();
  });
});

describe("letterLanguage", () => {
  it("names Korean for a month of Korean moments quoting English", () => {
    expect(
      letterLanguage([
        moment("출근길에 호수 위로 안개가 낮게 깔려 있었다."),
        moment('Past Lives를 다시 봤다. "In-yun"이라는 말이 계속 맴돈다.'),
        moment('카페 벽에 쓰여 있던 문장: "Slow is smooth, smooth is fast."'),
      ]),
    ).toEqual({ script: "Hangul", name: "Korean" });
  });

  it("names Japanese and Chinese", () => {
    expect(letterLanguage([moment("雨の音を聞いていた")])?.name).toBe(
      "Japanese",
    );
    expect(letterLanguage([moment("我今天和朋友看了电影")])?.name).toBe(
      "Chinese",
    );
  });

  it("leaves the language of a Latin or Cyrillic month to the model", () => {
    expect(letterLanguage([moment("Pluie sur la fenêtre")])).toEqual({
      script: "Latin",
      name: null,
    });
    expect(letterLanguage([moment("Туман над озером")])).toEqual({
      script: "Cyrillic",
      name: null,
    });
  });

  it("counts moments, not words", () => {
    expect(
      letterLanguage([
        moment(
          "A long walk by the lake with Ana, talking about everything and nothing until the light went",
        ),
        moment("첫눈"),
        moment("김치찌개"),
      ])?.name,
    ).toBe("Korean");
  });

  it("gives a tie to the most recent moment's language", () => {
    expect(
      letterLanguage([
        moment("첫눈", 3),
        moment("Rain on the window", 1),
        moment("김치찌개", 2),
        moment("Ramen with Ana", 4),
      ])?.script,
    ).toBe("Latin");
  });

  it("decides nothing when no moment has words in a known script", () => {
    expect(letterLanguage([moment(""), moment("  ")])).toBeNull();
    expect(letterLanguage([moment("ฝนตกที่หน้าต่าง")])).toBeNull();
  });
});
