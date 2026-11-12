import { describe, it, expect } from "vitest";
import { groupApplicationPayload } from "./application-fields";

describe("groupApplicationPayload — creator", () => {
  const payload = {
    displayName: "Priya Creates",
    tagline: "Beauty reviews",
    bio: "Five years of beauty content",
    categoryId: "cat_1",
    instagramHandle: "@priya",
    youtubeHandle: "priya",
    websiteUrl: "https://priya.example",
    contentSampleUrl: "https://youtu.be/abc",
    contentSampleType: "video",
    portfolioUrls: ["https://example.com/work"],
    audienceSize: "10k-50k",
    contentLanguages: ["english", "hindi"],
    contentFormats: ["short_video", "live_stream"],
    publishFrequency: "weekly",
    productExperience: "Affiliate content for 2 years",
    motivation: "Reach Indian shoppers",
    equipment: "iPhone 14",
  };

  it("returns Profile, Content & reach and Motivation & background sections", () => {
    const groups = groupApplicationPayload(payload, "creator");
    expect(groups.map((g) => g.label)).toEqual([
      "Profile",
      "Content & reach",
      "Motivation & background",
    ]);
  });

  it("labels structured values in human terms", () => {
    const groups = groupApplicationPayload(payload, "creator");
    const content = groups.find((g) => g.label === "Content & reach")!;
    const formats = content.fields.find((f) => f.key === "contentFormats")!;
    expect(formats.value).toBe("Short video, Live stream");
    const languages = content.fields.find((f) => f.key === "contentLanguages")!;
    expect(languages.value).toBe("English, Hindi");
    const frequency = content.fields.find((f) => f.key === "publishFrequency")!;
    expect(frequency.value).toBe("Weekly");
  });

  it("keeps unknown fields visible in the Other group", () => {
    const groups = groupApplicationPayload({ ...payload, futureField: "x" }, "creator");
    const other = groups.find((g) => g.label === "Other")!;
    expect(other.fields).toHaveLength(1);
    expect(other.fields[0].key).toBe("futureField");
  });

  it("handles an empty payload without crashing", () => {
    const groups = groupApplicationPayload({}, "creator");
    expect(Array.isArray(groups)).toBe(true);
  });

  it("handles null arrays and null structured fields", () => {
    const groups = groupApplicationPayload(
      { displayName: "X", audienceSize: null, contentLanguages: null, contentFormats: null },
      "creator"
    );
    const content = groups.find((g) => g.label === "Content & reach")!;
    expect(content.fields.find((f) => f.key === "audienceSize")!.value).toBe("");
  });
});

describe("groupApplicationPayload — brand", () => {
  it("groups brand fields under one Brand section", () => {
    const groups = groupApplicationPayload(
      { brandName: "Acme", website: "https://acme.example", category: "Beauty", contactEmail: "hi@acme.example", pitch: "We make lipsticks." },
      "brand"
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Brand");
    expect(groups[0].fields.map((f) => f.key)).toEqual([
      "brandName",
      "website",
      "category",
      "contactEmail",
      "pitch",
    ]);
  });
});
