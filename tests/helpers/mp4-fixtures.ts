export function createValidMp4Buffer(brand = 'isom', extraBytes = 16): Uint8Array {
  if (brand.length !== 4) {
    throw new Error('MP4 major brand must be exactly 4 ASCII characters');
  }
  const totalSize = 16 + extraBytes;
  const buf = new Uint8Array(totalSize);
  buf[0] = 0x00;
  buf[1] = 0x00;
  buf[2] = 0x00;
  buf[3] = 0x10;
  buf[4] = 0x66;
  buf[5] = 0x74;
  buf[6] = 0x79;
  buf[7] = 0x70;
  for (let i = 0; i < 4; i++) {
    buf[8 + i] = brand.charCodeAt(i);
  }
  buf[14] = 0x02;
  return buf;
}

export function createPngBuffer(): Uint8Array {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
}
