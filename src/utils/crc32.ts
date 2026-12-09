const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

/**
 * Computes standard IEEE 802.3 CRC32 over a byte buffer.
 */
export const computeCrc32 = (data: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    const byte = data[i];
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

/**
 * Computes an 8-character uppercase hex CRC32 checksum.
 */
export const computeCrc32Hex = (data: Uint8Array): string => {
  return computeCrc32(data).toString(16).toUpperCase().padStart(8, '0');
};

/**
 * Verifies a byte buffer against an expected CRC32 hex digest.
 */
export const verifyCrc32Hex = (data: Uint8Array, expectedHex: string): boolean => {
  return computeCrc32Hex(data) === expectedHex.toUpperCase();
};
