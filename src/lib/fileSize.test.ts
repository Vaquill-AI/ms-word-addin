import { describe, expect, it } from "vitest";
import { fileSizeError, formatMegabytes, MAX_REFERENCE_BYTES } from "./fileSize";

describe("formatMegabytes", () => {
  it("formats whole and fractional limits", () => {
    expect(formatMegabytes(MAX_REFERENCE_BYTES)).toBe("10MB");
    expect(formatMegabytes(2.5 * 1024 * 1024)).toBe("2.5MB");
  });
});

describe("fileSizeError", () => {
  it("allows files under or exactly at the limit", () => {
    expect(fileSizeError(0, MAX_REFERENCE_BYTES)).toBeNull();
    expect(fileSizeError(MAX_REFERENCE_BYTES - 1, MAX_REFERENCE_BYTES)).toBeNull();
    expect(fileSizeError(MAX_REFERENCE_BYTES, MAX_REFERENCE_BYTES)).toBeNull();
  });

  it("rejects files over the limit and names the limit", () => {
    expect(fileSizeError(MAX_REFERENCE_BYTES + 1, MAX_REFERENCE_BYTES)).toContain("10MB");
  });

  it("allows any size when no limit is set", () => {
    expect(fileSizeError(300 * 1024 * 1024)).toBeNull();
  });
});
