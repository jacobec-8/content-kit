// Looks at owner-uploaded files in the site's public folder, so the build can check they exist and
// size pictures.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from 'image-size';

const READABLE_IMAGES = Object.freeze(['jpg', 'png', 'webp']);
/** EXIF orientations 5-8 mean the photo is stored on its side (typical of phone photos). */
const FIRST_SIDEWAYS_ORIENTATION = 5;

/**
 * Width and height in pixels as the browser will show the picture.
 * @param {string} publicDir the folder the site serves from, e.g. "/site/public"
 * @param {string} sitePath e.g. "/uploads/banner.webp"
 * @returns {{ width: number, height: number }}
 * @throws when the file is missing or is not a JPG, PNG or WebP
 */
export function imageDimensions(publicDir, sitePath) {
  const { width, height, orientation, type } = imageSize(readFileSync(join(publicDir, sitePath)));
  if (!READABLE_IMAGES.includes(type)) throw new Error(`unsupported picture type: ${type}`);
  return orientation >= FIRST_SIDEWAYS_ORIENTATION ? { width: height, height: width } : { width, height };
}

/**
 * @param {string} publicDir
 * @returns {(sitePath: string, kind: 'image' | 'video') => string | null} what is wrong with an uploaded
 *   file, or null when it is usable
 */
export function fileProblemIn(publicDir) {
  return (sitePath, kind) => {
    const file = join(publicDir, sitePath);
    if (!existsSync(file) || !statSync(file).isFile()) return `file not found: ${sitePath}`;
    if (kind !== 'image') return statSync(file).size > 0 ? null : `is an empty file: ${sitePath}`;
    try {
      imageDimensions(publicDir, sitePath);
      return null;
    } catch {
      return `is not a readable JPG, PNG or WebP: ${sitePath}`;
    }
  };
}
