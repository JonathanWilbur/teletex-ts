// This approach was determined to be the fastest from benchmarking.
// Map lookings, pushing to an array of character codes, etc. were all tested.

// See https://en.wikipedia.org/wiki/ITU_T.61
//
// Bytes 0x00-0x7F are identical to ASCII. Anything absent from the tables
// below is passed through unchanged. Accent bytes are stored separately so
// the hot loop can tell a combining mark from a normal mapping without a
// second range check. Every mapped code point is in the BMP, so each one
// fits in a single UTF-16 code unit.

const codePointByByte: Uint16Array = new Uint16Array(256);
for (let byte: number = 0; byte < 256; byte++) {
    codePointByByte[byte] = byte;
}
codePointByByte[0xA4] = "$".charCodeAt(0);
codePointByByte[0xA6] = "#".charCodeAt(0);
codePointByByte[0xA8] = "¤".charCodeAt(0); // U+00A4
codePointByByte[0xB4] = "×".charCodeAt(0); // U+00D7
codePointByByte[0xB8] = "÷".charCodeAt(0); // U+00F7
codePointByByte[0xE0] = "Ω".charCodeAt(0); // U+2126
codePointByByte[0xE1] = "Æ".charCodeAt(0); // U+00C6
codePointByByte[0xE2] = "Ð".charCodeAt(0); // U+00D0
codePointByByte[0xE3] = "ª".charCodeAt(0); // U+00AA
codePointByByte[0xE4] = "Ħ".charCodeAt(0); // U+0126
codePointByByte[0xE6] = "Ĳ".charCodeAt(0); // U+0132
codePointByByte[0xE7] = "Ŀ".charCodeAt(0); // U+013F
codePointByByte[0xE8] = "Ł".charCodeAt(0); // U+0141
codePointByByte[0xE9] = "Ø".charCodeAt(0); // U+00D8
codePointByByte[0xEA] = "Œ".charCodeAt(0); // U+0152
codePointByByte[0xEB] = "º".charCodeAt(0); // U+00BA
codePointByByte[0xEC] = "Þ".charCodeAt(0); // U+00DE
codePointByByte[0xED] = "Ŧ".charCodeAt(0); // U+0166
codePointByByte[0xEE] = "Ŋ".charCodeAt(0); // U+014A
codePointByByte[0xEF] = "ŉ".charCodeAt(0); // U+0149
codePointByByte[0xF0] = "ĸ".charCodeAt(0); // U+0138
codePointByByte[0xF1] = "æ".charCodeAt(0); // U+00E6
codePointByByte[0xF2] = "đ".charCodeAt(0); // U+0111
codePointByByte[0xF3] = "ð".charCodeAt(0); // U+00F0
codePointByByte[0xF4] = "ħ".charCodeAt(0); // U+0127
codePointByByte[0xF5] = "ı".charCodeAt(0); // U+0131
codePointByByte[0xF6] = "ĳ".charCodeAt(0); // U+0133
codePointByByte[0xF7] = "ŀ".charCodeAt(0); // U+0140
codePointByByte[0xF8] = "ł".charCodeAt(0); // U+0142
codePointByByte[0xF9] = "ø".charCodeAt(0); // U+00F8
codePointByByte[0xFA] = "œ".charCodeAt(0); // U+0153
codePointByByte[0xFB] = "ß".charCodeAt(0); // U+00DF
codePointByByte[0xFC] = "þ".charCodeAt(0); // U+00FE
codePointByByte[0xFD] = "ŧ".charCodeAt(0); // U+0167
codePointByByte[0xFE] = "ŋ".charCodeAt(0); // U+014B

const accentByByte: Uint16Array = new Uint16Array(256);
accentByByte[0xC1] = 0x0300;
accentByByte[0xC2] = 0x0301;
accentByByte[0xC3] = 0x0302;
accentByByte[0xC4] = 0x0303;
accentByByte[0xC5] = 0x0304;
accentByByte[0xC6] = 0x0306;
accentByByte[0xC7] = 0x0307;
accentByByte[0xC8] = 0x0308;
accentByByte[0xC9] = 0x0308;
accentByByte[0xCA] = 0x030A;
accentByByte[0xCB] = 0x0327;
accentByByte[0xCC] = 0x0332;
accentByByte[0xCD] = 0x030B;
accentByByte[0xCE] = 0x0328;
accentByByte[0xCF] = 0x030C;

// Prefer the lowest byte when the decoder maps multiple bytes to one character.
// Accent bytes cannot be used as standalone characters.
const byteByCodePoint: Map<number, number> = new Map();
const byteByAccent: Map<number, number> = new Map();
for (let byte: number = 0; byte < 256; byte++) {
    const accent: number = accentByByte[byte];
    if (accent) {
        if (!byteByAccent.has(accent)) {
            byteByAccent.set(accent, byte);
        }
    } else {
        const codePoint: number = codePointByByte[byte];
        if (!byteByCodePoint.has(codePoint)) {
            byteByCodePoint.set(codePoint, byte);
        }
    }
}

/**
 * Fixed-size UTF-16 code-unit buffer flushed via `TextDecoder`. Keeps auxiliary
 * memory O(1) regardless of input size and avoids pushing large argument lists
 * onto the JS call stack with `String.fromCharCode.apply`.
 */
const CHAR_CODE_CHUNK: number = 0x4000;
const chunkBuffer: Uint16Array<ArrayBuffer> = new Uint16Array(CHAR_CODE_CHUNK);
const IS_LITTLE_ENDIAN: boolean = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
const utf16Decoder: TextDecoder = new TextDecoder(
    IS_LITTLE_ENDIAN ? "utf-16le" : "utf-16be",
    { ignoreBOM: true },
);

/**
 * @summary Convert a T.61 / Teletex String into a normal Unicode string.
 * @description
 *
 * This implementation is not known to be correct. There is not enough test data
 * out there, and frankly, the value of this code is pretty low. Just don't use
 * Teletex. It was abandoned by the ITU, after all.
 *
 * Any characters not recognized as valid T.61 characters (including C0/C1
 * control characters such as `NUL`, `ESC`, and `CSI`, as well as ISO-2022
 * escape sequences) are passed through to Unicode unchanged. Because of this
 * passthrough, distinct raw bytes can decode to the same character (for
 * example, `0x24` and `0xA4` both decode to `$`).
 *
 * This implementation handles conversion of diacritic modifiers by emitting
 * postfixed Unicode combining marks. The returned string is not Unicode
 * normalized; callers comparing or indexing decoded strings should normalize
 * the result (for example, via `.normalize("NFC")`).
 *
 * @param ttex The raw bytes of the T.61 string.
 * @returns The `string` equivalent.
 */
export
function teletexToString (ttex: Uint8Array): string {
    if (!(ttex instanceof Uint8Array)) {
        throw new TypeError("expected Uint8Array");
    }
    /**
     * In T.61, the accents prefix a base character, whereas they postfix it
     * in Unicode. This variable exists to store a prefix to perform this swap.
     */
    let accent: number = 0;
    let out: string = "";
    let pos: number = 0;
    for (let i: number = 0; i < ttex.length; i++) {
        const byte: number = ttex[i];
        const accentCode: number = accentByByte[byte];
        if (accentCode) {
            if (accent) {
                throw new Error("malformed teletex string: double accent");
            }
            accent = accentCode;
            continue;
        }
        if (pos >= CHAR_CODE_CHUNK - 1) {
            out += utf16Decoder.decode(chunkBuffer.subarray(0, pos));
            pos = 0;
        }
        chunkBuffer[pos++] = codePointByByte[byte];
        if (accent) {
            chunkBuffer[pos++] = accent;
            accent = 0;
        }
    }
    if (accent !== 0) {
        throw new Error("malformed teletex string: trailing accent");
    }
    if (pos > 0) {
        out += utf16Decoder.decode(chunkBuffer.subarray(0, pos));
    }
    return out;
}

/**
 * @summary Convert a Unicode string into T.61 / Teletex bytes.
 * @description
 *
 * This reverses the mappings and passthrough behavior of `teletexToString`.
 * When several bytes decode to the same character, the lowest byte is used.
 * Combining accents are moved before their base character. Input is not
 * Unicode-normalized; precomposed characters without a direct mapping must be
 * decomposed into a base character and combining accent before encoding.
 *
 * Characters without a mapping, standalone accents, and multiple accents on
 * one base cannot be represented.
 *
 * @param str The Unicode string to encode.
 * @returns The T.61 bytes.
 */
export
function stringToTeletex (str: string): Uint8Array {
    // Reject non-strings rather than implicitly converting them to strings.
    if (typeof str !== "string") {
        throw new TypeError("expected string");
    }

    // Every character the decoder produces is one UTF-16 code unit and maps
    // back to one byte, so the output has the same length as the input.
    const out: Uint8Array = new Uint8Array(str.length);

    for (let i: number = 0; i < str.length; i++) {
        // Find the byte for this character, including passthrough characters.
        const codePoint: number = str.charCodeAt(i);
        const byte: number | undefined = byteByCodePoint.get(codePoint);
        if (byte === undefined) {
            // A supported accent here has no base, or follows another accent.
            if (byteByAccent.has(codePoint)) {
                throw new Error("malformed unicode string: misplaced or double accent");
            }
            // Include the whole character in the error, even for a surrogate pair.
            const char: string = String.fromCodePoint(str.codePointAt(i)!);
            throw new RangeError(`character cannot be represented in teletex: ${char}`);
        }

        // Look ahead for a Unicode accent after this base character. At the
        // end of the string, charCodeAt returns NaN, which is not in the map.
        const accent: number | undefined = byteByAccent.get(str.charCodeAt(i + 1));
        if (accent !== undefined) {
            // Teletex places the accent first, so reverse their order.
            out[i] = accent;
            out[i + 1] = byte;
            i++; // The accent is already encoded; skip it on the next iteration.
        } else {
            out[i] = byte;
        }
    }
    return out;
}

export default teletexToString;
