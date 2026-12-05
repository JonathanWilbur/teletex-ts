import { stringToTeletex, teletexToString } from "./index.mjs";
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

describe("stringToTeletex", () => {
    it("encodes empty strings, ASCII, controls, and mapped characters", () => {
        assert.deepEqual(stringToTeletex(""), new Uint8Array());
        assert.deepEqual(
            stringToTeletex("\0Big$# ¤×÷ΩĦœ\u0080"),
            Uint8Array.from([0, 0x42, 0x69, 0x67, 0x24, 0x23, 0x20, 0xA8, 0xB4, 0xB8, 0xE0, 0xE4, 0xFA, 0x80]),
        );
    });

    it("transposes combining accents before their base characters", () => {
        const input = "BigBo\u0303i\u0304!\u0308";
        const bytes = Uint8Array.from([0x42, 0x69, 0x67, 0x42, 0xC4, 0x6F, 0xC5, 0x69, 0xC8, 0x21]);
        assert.deepEqual(stringToTeletex(input), bytes);
        assert.equal(teletexToString(bytes), input);
    });

    it("encodes decomposed accents and directly mapped precomposed characters", () => {
        const input = "Café Á la carte".normalize("NFD");
        const bytes = Uint8Array.from([
            0x43, 0x61, 0x66, 0xC2, 0x65, 0x20, 0xC2, 0x41,
            0x20, 0x6C, 0x61, 0x20, 0x63, 0x61, 0x72, 0x74, 0x65,
        ]);
        assert.deepEqual(stringToTeletex(input), bytes);
        assert.equal(teletexToString(bytes), input);
        assert.deepEqual(stringToTeletex("åΩ"), Uint8Array.from([0xE5, 0xE0]));
        for (const char of ["é", "Á", "Ω", "ǻ"]) {
            assert.throws(() => stringToTeletex(char), RangeError);
        }
    });

    it("round-trips every decodable byte and every accent/base combination", () => {
        const bases: number[] = [];
        const canonicalBases = new Map<string, number>();
        for (let byte = 0; byte < 256; byte++) {
            if (byte >= 0xC1 && byte <= 0xCF) {
                continue;
            }
            bases.push(byte);
            const decoded = teletexToString(Uint8Array.of(byte));
            if (!canonicalBases.has(decoded)) {
                canonicalBases.set(decoded, byte);
            }
            const encoded = stringToTeletex(decoded);
            assert.deepEqual(encoded, Uint8Array.of(canonicalBases.get(decoded)!));
            assert.equal(teletexToString(encoded), decoded);
        }

        for (let accent = 0xC1; accent <= 0xCF; accent++) {
            for (const base of bases) {
                const decoded = teletexToString(Uint8Array.of(accent, base));
                const encoded = stringToTeletex(decoded);
                assert.deepEqual(
                    encoded,
                    Uint8Array.of(accent === 0xC9 ? 0xC8 : accent, canonicalBases.get(decoded[0])!),
                );
                assert.equal(teletexToString(encoded), decoded);
            }
        }
    });

    it("round-trips longer mixed strings", () => {
        const input = "a".repeat(0x4000) + "o\u0303$Ω\u0327" + "z".repeat(0x4000);
        assert.equal(teletexToString(stringToTeletex(input)), input);
    });

    it("rejects standalone and multiple accents", () => {
        assert.throws(() => stringToTeletex("\u0301"), /accent/);
        assert.throws(() => stringToTeletex("a\u0301\u0300"), /accent/);
        assert.throws(() => stringToTeletex("å\u0301\u0300"), /accent/);
    });

    it("rejects unrepresentable characters without truncating them", () => {
        for (const input of ["€", "😀", "a\u030F", "\uD800", "\uDC00", "abc😀def"]) {
            assert.throws(() => stringToTeletex(input), RangeError);
        }
    });

    it("preserves supplementary code points and combining marks when rejecting them", () => {
        for (const char of ["😀", "\u{1D165}"]) {
            assert.throws(
                () => stringToTeletex(`a${char}b`),
                { name: "RangeError", message: `character cannot be represented in teletex: ${char}` },
            );
        }
    });

    it("throws TypeError on non-string inputs", () => {
        for (const input of [null, undefined, 123, new String("abc"), Uint8Array.of(65)]) {
            assert.throws(() => stringToTeletex(input as unknown as string), TypeError);
        }
    });
});
