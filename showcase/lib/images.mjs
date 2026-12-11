/**
 * Image metadata without pulling in a decoding library.
 *
 * Only the container headers are read, which is all we need to reject
 * badges, tracking pixels and unreadable files before they reach the site.
 */

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPng(buffer) {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function readGif(buffer) {
  if (buffer.length < 10) return null;
  const header = buffer.subarray(0, 6).toString("ascii");
  if (header !== "GIF87a" && header !== "GIF89a") return null;
  return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
}

function readJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buffer[offset + 1];
    // Standalone markers
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2) return null;
    // SOF0..SOF15, excluding DHT (c4), JPG (c8) and DAC (cc)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        width: buffer.readUInt16BE(offset + 7),
        height: buffer.readUInt16BE(offset + 5),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function readWebp(buffer) {
  if (buffer.length < 30) return null;
  if (buffer.subarray(0, 4).toString("ascii") !== "RIFF") return null;
  if (buffer.subarray(8, 12).toString("ascii") !== "WEBP") return null;
  const chunk = buffer.subarray(12, 16).toString("ascii");

  if (chunk === "VP8 ") {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    const width = 1 + buffer.readUIntLE(24, 3);
    const height = 1 + buffer.readUIntLE(27, 3);
    return { width, height };
  }
  return null;
}

/** Detect format + pixel dimensions from a buffer. Returns null if unknown. */
export function imageInfo(buffer) {
  if (!buffer || buffer.length < 12) return null;
  const png = readPng(buffer);
  if (png) return { ...png, format: "png" };
  const jpeg = readJpeg(buffer);
  if (jpeg) return { ...jpeg, format: "jpeg" };
  const webp = readWebp(buffer);
  if (webp) return { ...webp, format: "webp" };
  const gif = readGif(buffer);
  if (gif) return { ...gif, format: "gif" };
  if (buffer.subarray(0, 5).toString("ascii").trim().startsWith("<svg") ||
      buffer.subarray(0, 200).toString("utf8").includes("<svg")) {
    return { format: "svg", width: null, height: null };
  }
  return null;
}

export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** True when a README image is large enough to be a real screenshot. */
export function isUsableImage(info, { minWidth = 480, minHeight = 240 } = {}) {
  if (!info || !info.width || !info.height) return false;
  if (info.format === "svg") return false;
  return info.width >= minWidth && info.height >= minHeight;
}

export function extensionFor(format) {
  if (format === "jpeg") return "jpg";
  if (format === "webp") return "webp";
  if (format === "gif") return "gif";
  return "png";
}
