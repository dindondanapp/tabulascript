import { describe, expect, it } from "vitest";
import { TabulaError } from "../../src/errors.js";

describe("TabulaError", () => {
  it("carries message and line", () => {
    const e = new TabulaError("bad token", 42);
    expect(e.message).toBe("bad token");
    expect(e.line).toBe(42);
    expect(e.name).toBe("TabulaError");
  });

  it("allows omitting line for runtime errors", () => {
    const e = new TabulaError("undefined variable");
    expect(e.message).toBe("undefined variable");
    expect(e.line).toBeUndefined();
  });

  it("formats nicely with toString", () => {
    expect(new TabulaError("bad", 7).toString()).toBe("TabulaError at line 7: bad");
    expect(new TabulaError("oops").toString()).toBe("TabulaError: oops");
  });

  it("is an instance of Error and TabulaError", () => {
    const e = new TabulaError("x", 1);
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(TabulaError);
  });
});
