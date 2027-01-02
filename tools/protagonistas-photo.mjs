// Check the public asset only. Keep the unmodified original outside the repository.
import { imageSize } from './robot-presentation.mjs';

export function checkPortrait(photo, bytes) {
  function check(ok, issue) {
    if (!ok) throw new Error(`Portrait ${photo.file}: ${issue}`);
  }
  let size;
  if (photo.file.endsWith('.webp')) {
    check(bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
      && bytes.readUInt32LE(4) + 8 === bytes.length, 'invalid WebP');
    let pixels = false;
    for (let i = 12; i < bytes.length;) {
      const type = bytes.toString('ascii', i, i + 4);
      check(['VP8X', 'ICCP', 'ALPH', 'VP8 ', 'VP8L'].includes(type), 'remove metadata and non-image chunks');
      if (type === 'VP8 ' || type === 'VP8L') pixels = true;
      const n = bytes.readUInt32LE(i + 4);
      i += 8 + n + n % 2;
      check(i <= bytes.length, 'invalid WebP chunk');
    }
    check(pixels, 'missing image');
    size = imageSize(bytes);
  } else {
    check(bytes.length > 10 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9, 'invalid JPEG');
    let scan = false;
    for (let i = 2; i < bytes.length - 2;) {
      check(bytes[i++] === 0xff, 'invalid JPEG marker');
      while (bytes[i] === 0xff) i++;
      const marker = bytes[i++];
      const n = bytes.readUInt16BE(i);
      check(n >= 2 && i + n <= bytes.length, 'invalid JPEG segment');
      if (marker === 0xfe || (marker >= 0xe0 && marker <= 0xef)) {
        const tag = bytes.toString('ascii', i + 2, i + 6);
        check((marker === 0xe0 && tag === 'JFIF') || (marker === 0xe2 && tag === 'ICC_') ||
          (marker === 0xee && tag === 'Adob'), 'remove camera metadata or comments');
      }
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        check(n >= 8, 'invalid JPEG frame');
        size = { width: bytes.readUInt16BE(i + 5), height: bytes.readUInt16BE(i + 3) };
      }
      i += n;
      if (marker === 0xda) {
        scan = true;
        // Skip escaped bytes and restart markers, but still inspect later scans.
        while (i < bytes.length - 2) {
          i = bytes.indexOf(0xff, i);
          check(i >= 0, 'incomplete scan');
          if (bytes[i + 1] !== 0 && (bytes[i + 1] < 0xd0 || bytes[i + 1] > 0xd7)) break;
          i += 2;
        }
      }
    }
    check(scan, 'missing image');
  }
  check(size && size.width === photo.width && size.height === photo.height, 'check the recorded dimensions');
}
