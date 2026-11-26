import { describe, expect, it } from "vitest";
import { riskPresentation, riskToneClass, UNSCORED_RISK_TITLE } from "./moderation-display";

describe("riskPresentation", () => {
  it("treats a null decision as never assessed even when the score is 0", () => {
    const risk = riskPresentation(0, null);
    expect(risk.scored).toBe(false);
    expect(risk.score).toBeNull();
    expect(risk.level).toBe("unscored");
    expect(risk.label).toBe("Not scored");
    expect(risk.title).toBe(UNSCORED_RISK_TITLE);
  });

  it("treats an undefined decision as never assessed", () => {
    expect(riskPresentation(50, undefined).scored).toBe(false);
  });

  it("treats an empty or whitespace decision as never assessed", () => {
    expect(riskPresentation(12, "").scored).toBe(false);
    expect(riskPresentation(12, "   ").scored).toBe(false);
  });

  it("treats a scored 0 as clean rather than unscored", () => {
    const risk = riskPresentation(0, "AUTO_PASS");
    expect(risk).toMatchObject({ scored: true, score: 0, level: "low", label: "Risk 0" });
  });

  it("bands scores at 30 and 60", () => {
    expect(riskPresentation(29, "AUTO_HELD").level).toBe("low");
    expect(riskPresentation(30, "AUTO_HELD").level).toBe("medium");
    expect(riskPresentation(59, "AUTO_HELD").level).toBe("medium");
    expect(riskPresentation(60, "AUTO_HELD").level).toBe("high");
  });

  it("reports the decision and score in the hover title", () => {
    expect(riskPresentation(72, "AUTO_DUPLICATE").title).toBe("AUTO_DUPLICATE · score 72/100");
  });

  it("defends against a missing or non-finite score on an assessed row", () => {
    expect(riskPresentation(null, "MANUAL_APPROVED").score).toBe(0);
    expect(riskPresentation(Number.NaN, "MANUAL_APPROVED").score).toBe(0);
  });

  it("maps every level to a tone, keeping unscored muted", () => {
    expect(riskToneClass("high")).toBe("text-error");
    expect(riskToneClass("medium")).toBe("text-warning");
    expect(riskToneClass("low")).toBe("text-ink-2");
    expect(riskToneClass("unscored")).toBe("text-ink-3");
  });
});
