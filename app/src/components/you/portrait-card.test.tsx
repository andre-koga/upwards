import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  PortraitCard,
  PortraitRadar,
  PortraitTypesGallery,
} from "./portrait-card";
import type { TraitScores } from "@/lib/personality/items";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const self: TraitScores = {
  openness: 83,
  conscientiousness: 68,
  extraversion: 37,
  agreeableness: 72,
  neuroticism: 54,
};

describe("compact You portrait", () => {
  it("uses the real animal type and a five-axis chart with the test scores", () => {
    const html = renderToStaticMarkup(
      <PortraitCard scores={self} onOpen={() => {}} />
    );
    expect(html).toContain("/animals/owl.png");
    expect(html).toContain("OPIWS");
    expect(html).toContain("goals.viewPortrait");
    expect(html).toContain("traits.openness.name 83");
    expect(html).toContain("traits.extraversion.name 37");
    expect(html).not.toContain("result.lastTime");
  });

  it("exposes journal and past results only when supplied", () => {
    const html = renderToStaticMarkup(
      <PortraitRadar
        self={self}
        journal={{ ...self, openness: 65 }}
        last={{ ...self, openness: 42 }}
        choices={{ openness: 79 }}
      />
    );
    expect(html).toContain("result.journal: traits.openness.name 65");
    expect(html).toContain("goals.lastTest: traits.openness.name 42");
    expect(html).toContain("result.choices: traits.openness.name 79");
    expect(html).toContain('stroke-dasharray="7 4"');
    expect(html).toContain('stroke-dasharray="2 5"');
  });

  it("renders every real animal, grouped in the four habitats", () => {
    const html = renderToStaticMarkup(<PortraitTypesGallery scores={self} />);
    expect((html.match(/<li\b/g) ?? []).length).toBe(32);
    expect((html.match(/<section/g) ?? []).length).toBe(4);
    expect(html).toContain("types.you");
  });
});
