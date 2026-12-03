import { describe, expect, it } from '@jest/globals';
import { base64ToBytes, bytesToBase64 } from '../services/binaryEncoding';

describe('binaryEncoding', () => {
  it('encodes and decodes empty values', () => {
    expect(bytesToBase64(new Uint8Array())).toBe('');
    expect(base64ToBytes('')).toEqual(new Uint8Array());
  });

  it('encodes and decodes small byte arrays', () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255]);

    expect(bytesToBase64(bytes)).toBe('AAEC/f7/');
    expect(base64ToBytes('AAEC/f7/')).toEqual(bytes);
  });

  it('round-trips arrays larger than the encoding chunk size', () => {
    const bytes = Uint8Array.from(
      { length: 0x8001 },
      (_value, index) => index % 256,
    );

    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});
