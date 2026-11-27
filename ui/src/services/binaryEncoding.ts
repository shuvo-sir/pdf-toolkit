const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_CHUNK_BYTES = 0x8000;

/**
 * Decodes Base64 without relying on atob, avoiding large intermediate binary
 * strings when reading a PDF from the local file system.
 *
 * @param base64 Base64 text returned by expo-file-system.
 * @returns The decoded PDF bytes.
 * @throws If the input is malformed Base64.
 */
export function base64ToBytes(base64: string): Uint8Array {
  if (base64.length % 4 !== 0) {
    throw new Error('The selected file could not be decoded.');
  }

  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const output = new Uint8Array((base64.length / 4) * 3 - padding);
  const lookup = new Int16Array(128);
  lookup.fill(-1);
  for (let index = 0; index < BASE64_ALPHABET.length; index += 1) {
    lookup[BASE64_ALPHABET.charCodeAt(index)] = index;
  }

  let outputIndex = 0;
  for (let chunkStart = 0; chunkStart < base64.length; chunkStart += 0x8000) {
    const chunkEnd = Math.min(chunkStart + 0x8000, base64.length);
    for (let index = chunkStart; index < chunkEnd; index += 4) {
      const firstCode = base64.charCodeAt(index);
      const secondCode = base64.charCodeAt(index + 1);
      const thirdChar = base64.charCodeAt(index + 2);
      const fourthChar = base64.charCodeAt(index + 3);
      const first = firstCode < 128 ? lookup[firstCode] : -1;
      const second = secondCode < 128 ? lookup[secondCode] : -1;
      const third =
        thirdChar === 61 ? 0 : thirdChar < 128 ? lookup[thirdChar] : -1;
      const fourth =
        fourthChar === 61 ? 0 : fourthChar < 128 ? lookup[fourthChar] : -1;
      if (first < 0 || second < 0 || third < 0 || fourth < 0) {
        throw new Error('The selected file could not be decoded.');
      }
      if (
        (thirdChar === 61 && (fourthChar !== 61 || index + 4 !== base64.length)) ||
        (fourthChar === 61 && index + 4 !== base64.length)
      ) {
        throw new Error('The selected file could not be decoded.');
      }

      const value = (first << 18) | (second << 12) | (third << 6) | fourth;
      if (outputIndex < output.length) output[outputIndex++] = (value >> 16) & 0xff;
      if (outputIndex < output.length) output[outputIndex++] = (value >> 8) & 0xff;
      if (outputIndex < output.length) output[outputIndex++] = value & 0xff;
    }
  }
  return output;
}

/**
 * Encodes PDF bytes as Base64 in bounded chunks suitable for expo-file-system.
 *
 * @param bytes Binary PDF contents.
 * @returns Base64 text.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    let end = Math.min(offset + BASE64_CHUNK_BYTES, bytes.length);
    if (end < bytes.length) end -= (end - offset) % 3;
    let encoded = '';
    for (let index = offset; index < end; index += 3) {
      const first = bytes[index];
      const hasSecond = index + 1 < end;
      const hasThird = index + 2 < end;
      const second = hasSecond ? bytes[index + 1] : 0;
      const third = hasThird ? bytes[index + 2] : 0;

      encoded += BASE64_ALPHABET[first >> 2];
      encoded += BASE64_ALPHABET[((first & 0x03) << 4) | (second >> 4)];
      encoded += hasSecond
        ? BASE64_ALPHABET[((second & 0x0f) << 2) | (third >> 6)]
        : '=';
      encoded += hasThird ? BASE64_ALPHABET[third & 0x3f] : '=';
    }
    chunks.push(encoded);
    offset = end;
  }
  return chunks.join('');
}
