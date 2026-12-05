# ITU-T Recommendation T.61 Teletex and Unicode in TypeScript

[![JSR](https://jsr.io/badges/@wildboar/teletex)](https://jsr.io/@wildboar/teletex)

ITU-T Recommendation T.61 specifies the T.61 character set for use in an
ancient telecommunications service called "Teletex." For this reason, the
words "Teletex" and "T.61" are often used interchangeably when talking about
character encodings, including by the ITU-T themselves.

Teletex character encodings are scarcely used anymore, except in ASN.1
specifications, but even then, it appears in legacy ASN.1 protocols and even
there, most implementations just treat Teletex as ASCII. This is mostly
accurate, since the first 127 characters overlaps with ASCII, although some
characters that are defined in ASCII are not defined in T.61.

See [the Wikipedia page on T.61](https://en.wikipedia.org/wiki/ITU_T.61).

## This Module

This module is ESM-only. I will not produce a CommonJS equivalent. Please get
with the times and use ESM.

This module has no dependencies and exports functions for decoding and encoding.

This code was written by a human, with some assistance from Cursor IDE. I would
say about 90% of the code in this module was written by a real human.

## Usage

```typescript
import { stringToTeletex, teletexToString } from "teletex";

const bytes = stringToTeletex("Cafe\u0301");
// Uint8Array [0x43, 0x61, 0x66, 0xC2, 0x65]
const text = teletexToString(bytes);
// "Cafe\u0301" (normalize to NFC for "Café")
```

The encoder reverses the decoder's mappings, including its passthrough of
unrecognized bytes and controls. It accepts combining accents after their base
character but does not normalize its input. Precomposed characters without a
direct mapping (such as `é`), unsupported characters, standalone accents, and
multiple accents on one base throw. Calling `.normalize("NFD")` first can make
some precomposed strings encodable, but can also change directly mapped
characters or produce unsupported sequences.

Some bytes decode to the same character; encoding chooses the lowest matching
byte. For example, both `0x24` and `0xA4` decode to `$`, which encodes as
`0x24`. Byte-for-byte round-trips are therefore not guaranteed.

## See Also

- [Meerkat DSA](https://wildboar-software.github.io/directory/), an X.500 DSA
  (not just LDAP server) that I wrote, which will use this.
- [ASN.1 Typescript Libraries](https://github.com/Wildboar-Software/asn1-typescript-libraries)
  where this will be used (see `or-address`, `pki-stub`, `x500`, and `x400` at least)
