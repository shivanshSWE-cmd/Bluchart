/**
 * Pure TypeScript LZ4 Block Codec with a 4-byte little-endian uncompressed-length prefix.
 * Provides deterministic, zero-native-dependency compression before AES-256-GCM encryption.
 */

const MIN_MATCH = 4;
const HASH_LOG = 12;
const HASH_SIZE = 1 << HASH_LOG;
const LAST_LITERALS = 5;
const MF_LIMIT = 12;

const hash4 = (buf: Uint8Array, pos: number): number => {
  const seq =
    buf[pos] |
    (buf[pos + 1] << 8) |
    (buf[pos + 2] << 16) |
    (buf[pos + 3] << 24);
  return ((Math.imul(seq, 2654435761) >>> 0) >>> (32 - HASH_LOG)) & (HASH_SIZE - 1);
};

const writeLength = (out: number[], extraLength: number): void => {
  let rem = extraLength;
  while (rem >= 255) {
    out.push(255);
    rem -= 255;
  }
  out.push(rem);
};

/**
 * Compresses bytes using LZ4 block encoding prefixed with 4-byte uncompressed length.
 */
export const compressLZ4 = (input: Uint8Array): Uint8Array => {
  const len = input.length;
  const out: number[] = [
    len & 0xff,
    (len >>> 8) & 0xff,
    (len >>> 16) & 0xff,
    (len >>> 24) & 0xff,
  ];

  if (len === 0) {
    return new Uint8Array(out);
  }

  const hashTable = new Int32Array(HASH_SIZE).fill(-1);
  let anchor = 0;
  let ip = 0;
  const limit = len - MF_LIMIT;

  while (ip < limit) {
    const h = hash4(input, ip);
    const ref = hashTable[h];
    hashTable[h] = ip;

    if (
      ref >= 0 &&
      ip - ref <= 0xffff &&
      input[ref] === input[ip] &&
      input[ref + 1] === input[ip + 1] &&
      input[ref + 2] === input[ip + 2] &&
      input[ref + 3] === input[ip + 3]
    ) {
      let matchLen = MIN_MATCH;
      const maxMatch = len - LAST_LITERALS;
      while (ip + matchLen < maxMatch && input[ref + matchLen] === input[ip + matchLen]) {
        matchLen += 1;
      }

      const litLen = ip - anchor;
      const mlCode = Math.min(matchLen - MIN_MATCH, 15);
      const token = ((Math.min(litLen, 15) & 0x0f) << 4) | (mlCode & 0x0f);
      out.push(token);

      if (litLen >= 15) {
        writeLength(out, litLen - 15);
      }
      for (let i = 0; i < litLen; i += 1) {
        out.push(input[anchor + i]);
      }

      const offset = ip - ref;
      out.push(offset & 0xff, (offset >>> 8) & 0xff);

      if (matchLen - MIN_MATCH >= 15) {
        writeLength(out, matchLen - MIN_MATCH - 15);
      }

      ip += matchLen;
      anchor = ip;
      if (ip < limit) {
        hashTable[hash4(input, ip - 2)] = ip - 2;
      }
    } else {
      ip += 1;
    }
  }

  const lastLitLen = len - anchor;
  const lastToken = (Math.min(lastLitLen, 15) & 0x0f) << 4;
  out.push(lastToken);
  if (lastLitLen >= 15) {
    writeLength(out, lastLitLen - 15);
  }
  for (let i = anchor; i < len; i += 1) {
    out.push(input[i]);
  }

  return new Uint8Array(out);
};

/**
 * Decompresses bytes encoded with `compressLZ4`.
 */
export const decompressLZ4 = (compressed: Uint8Array): Uint8Array => {
  if (compressed.length < 4) {
    throw new Error('Invalid LZ4 stream: missing header');
  }

  const expectedLen =
    (compressed[0] |
      (compressed[1] << 8) |
      (compressed[2] << 16) |
      (compressed[3] << 24)) >>>
    0;

  if (expectedLen === 0) {
    return new Uint8Array(0);
  }

  const output = new Uint8Array(expectedLen);
  let src = 4;
  let dst = 0;

  while (src < compressed.length) {
    const token = compressed[src++];
    let litLen = (token >>> 4) & 0x0f;
    if (litLen === 15) {
      let extra = 255;
      while (extra === 255 && src < compressed.length) {
        extra = compressed[src++];
        litLen += extra;
      }
    }

    if (src + litLen > compressed.length || dst + litLen > expectedLen) {
      throw new Error('Corrupt LZ4 stream: literal bounds exceeded');
    }

    for (let i = 0; i < litLen; i += 1) {
      output[dst++] = compressed[src++];
    }

    if (src >= compressed.length) {
      break;
    }

    if (src + 2 > compressed.length) {
      throw new Error('Corrupt LZ4 stream: truncated match offset');
    }

    const offset = compressed[src] | (compressed[src + 1] << 8);
    src += 2;
    if (offset === 0 || offset > dst) {
      throw new Error('Corrupt LZ4 stream: invalid match offset');
    }

    let matchLen = (token & 0x0f) + MIN_MATCH;
    if ((token & 0x0f) === 15) {
      let extra = 255;
      while (extra === 255 && src < compressed.length) {
        extra = compressed[src++];
        matchLen += extra;
      }
    }

    if (dst + matchLen > expectedLen) {
      throw new Error('Corrupt LZ4 stream: match overflow');
    }

    let matchPos = dst - offset;
    for (let i = 0; i < matchLen; i += 1) {
      output[dst++] = output[matchPos++];
    }
  }

  if (dst !== expectedLen) {
    throw new Error(`Corrupt LZ4 stream: expected ${expectedLen} bytes, decoded ${dst}`);
  }

  return output;
};
