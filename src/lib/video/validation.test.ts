import { describe, expect, it } from "vitest";
import {
  classifyBunnyStatus,
  MAX_BYTES,
  MAX_DURATION_SECONDS,
  validateDeclaredUpload,
  validateTranscodeMetadata,
} from "./validation";

describe("classifyBunnyStatus", () => {
  it("maps terminal and intermediate states", () => {
    expect(classifyBunnyStatus(0)).toBe("processing");
    expect(classifyBunnyStatus(2)).toBe("processing");
    expect(classifyBunnyStatus(3)).toBe("finished");
    expect(classifyBunnyStatus(4)).toBe("finished");
    expect(classifyBunnyStatus(5)).toBe("failed");
    expect(classifyBunnyStatus(9)).toBe("failed");
  });
});

describe("validateDeclaredUpload", () => {
  it("accepts values at the boundary and rejects just beyond", () => {
    expect(validateDeclaredUpload({ bytes: MAX_BYTES })).toBeNull();
    expect(validateDeclaredUpload({ bytes: MAX_BYTES + 1 })).toBe("file_too_large");
  });
});

describe("validateTranscodeMetadata", () => {
  it("accepts a valid clip", () => {
    expect(validateTranscodeMetadata({ durationSeconds: 30, bunnyStatus: 3 })).toBeNull();
  });
  it("rejects failed encodes and out-of-range duration", () => {
    expect(validateTranscodeMetadata({ durationSeconds: 30, bunnyStatus: 5 })).toBe("encode_failed");
    expect(validateTranscodeMetadata({ durationSeconds: MAX_DURATION_SECONDS + 1 })).toBe("duration_out_of_range");
    expect(validateTranscodeMetadata({ durationSeconds: null })).toBe("duration_out_of_range");
  });
});
