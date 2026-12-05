// Minimal zip reader (stored + deflate), zero dependencies. Reads from a Buffer.
import { inflateRawSync } from 'node:zlib';
import { FriendlyError } from '../core/errors.mjs';

export function isZip(buf) {
  return buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
}

/** @returns {{name: string, size: number, read: () => Buffer}[]} */
export function listZip(buf) {
  // Find End Of Central Directory (scan back up to 64KB + 22).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new FriendlyError('ZIP_BAD');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (p === 0xffffffff || count === 0xffff) throw new FriendlyError('ZIP64');
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new FriendlyError('ZIP_BAD');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    entries.push({
      name,
      size: usize,
      read() {
        const lnlen = buf.readUInt16LE(local + 26);
        const lxlen = buf.readUInt16LE(local + 28);
        const start = local + 30 + lnlen + lxlen;
        const data = buf.subarray(start, start + csize);
        if (method === 0) return Buffer.from(data);
        if (method === 8) { try { return inflateRawSync(data); } catch { throw new FriendlyError('ZIP_BAD'); } }
        throw new FriendlyError('ZIP_BAD');
      },
    });
  }
  return entries;
}
