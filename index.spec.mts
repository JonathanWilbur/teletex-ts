import { teletexToString } from "./index.mjs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("teletexToString", () => {
    it("translates unequivalent characters", () => {
        const encoder = new TextEncoder();
        const input = Uint8Array.from([
            ...encoder.encode("Big"),
            0xA4,
            ...encoder.encode("Money"),
            0xA4,
        ]);
        const output = teletexToString(input);
        assert.equal(output, "Big$Money$");
    });

    it("transposes and translates diacritics", () => {
        const encoder = new TextEncoder();
        const input = Uint8Array.from([
            ...encoder.encode("BigB"),
            0xC4,
            "o".charCodeAt(0),
            0xC5,
            "i".charCodeAt(0),
        ]);
        const output = teletexToString(input);
        assert.equal(output, "BigBo\u{0303}i\u{0304}");
    });

    it("decodes an empty string", () => {
        const input = new Uint8Array();
        const output = teletexToString(input);
        assert.equal(output, "");
    });

    it("throws when encountering a double accent", () => {
        const encoder = new TextEncoder();
        const input = Uint8Array.from([
            ...encoder.encode("BigB"),
            0xC4,
            0xC4,
            "o".charCodeAt(0),
            0xC5,
            "i".charCodeAt(0),
        ]);
        assert.throws(() => {
            teletexToString(input);
        });
    });

    it("throws when encountering a trailing accent", () => {
        const encoder = new TextEncoder();
        const input = Uint8Array.from([
            ...encoder.encode("BigB"),
            0xC4,
            "o".charCodeAt(0),
            0xC5,
            "i".charCodeAt(0),
            0xC4,
        ]);
        assert.throws(() => {
            teletexToString(input);
        });
    });

    it("decodes inputs larger than the internal chunk buffer, including accents at the boundary", () => {
        const prefixLen = 0x4000 - 1;
        const input = new Uint8Array(prefixLen + 3);
        input.fill("a".charCodeAt(0), 0, prefixLen);
        input[prefixLen] = 0xC4;
        input[prefixLen + 1] = "o".charCodeAt(0);
        input[prefixLen + 2] = 0xA4;
        const output = teletexToString(input);
        assert.equal(output, "a".repeat(prefixLen) + "o\u{0303}$");
    });

    it("throws TypeError on non-Uint8Array inputs", () => {
        assert.throws(
            () => teletexToString(new Int8Array([-92]) as unknown as Uint8Array),
            TypeError,
        );
        assert.throws(
            () => teletexToString([0x41] as unknown as Uint8Array),
            TypeError,
        );
        assert.throws(
            () => teletexToString(null as unknown as Uint8Array),
            TypeError,
        );
    });
});
