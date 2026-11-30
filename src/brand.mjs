// The editor wearing a site's look: its logo, its colours and an optional bar across the top.
// A site sets this as `brand` in content.config.mjs. The name and logo are settings of Sveltia CMS;
// the colours and the bar are a stylesheet of our own laid over it, so check them when the editor
// (EDITOR_VERSION) is upgraded.
import { esc } from './format.mjs';

/** The stylesheet written beside the editor page when a site has colours or a bar. */
export const THEME_FILE = 'theme.css';

const SETTINGS = ['logo', 'color', 'background', 'bar'];
const BAR_SETTINGS = ['title', 'note'];
const HEX = /^#[0-9a-f]{6}$/i;
/** A path on the site itself: one leading slash, and nothing that could point elsewhere. */
const LOGO = /^(?!.*(\.\.|\/\/))\/[\w./-]+\.(png|jpe?g|webp|svg)$/i;
const BAR_TITLE_MAX = 80;
const BAR_NOTE_MAX = 160;

/** White writing on a button must stand out at least this much (the WCAG AA ratio for text). */
const MIN_CONTRAST = 4.5;
/** Page backgrounds, from the form itself (lightest) to the selected row: their lightness, in percent. */
const BACKGROUND_LIGHTNESS = [99, 98, 94, 89, 80];
/** A vivid background colour is toned down to this saturation, so the form stays calm. */
const BACKGROUND_SATURATION_MAX = 60;
/** With no background colour given, the backgrounds are this soft a tint of the brand colour. */
const BACKGROUND_SATURATION_DEFAULT = 25;
const SHADE_STEP = 6;
/** In the dark theme a button is at least this light, or it would vanish into the page. */
const DARK_THEME_BUTTON_LIGHTNESS = 38;
const DARK_THEME_TEXT_LIGHTNESS = 72;
const BAR_LIGHTNESS = 10;
const BAR_SATURATION_MAX = 20;
/** The ring around the field being typed in, and its fainter form: the button colour, see-through. */
const RING_OPACITY = ' / 60%';
const FAINT_RING_OPACITY = ' / 40%';
const DEGREES_PER_SIXTH = 60;
/** The WCAG formulas for how bright a colour looks and how far apart two colours are. */
const SRGB_LINEAR_BELOW = 0.04045;
const LUMINANCE_OF = [0.2126, 0.7152, 0.0722];
const WHITE_LUMINANCE = 1;
const CONTRAST_OFFSET = 0.05;

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function rejectUnknown(value, allowed, what) {
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown) throw new Error(`content config: ${what} has no setting "${unknown}" (it has: ${allowed.join(', ')})`);
}

function colour(value, name) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !HEX.test(value)) throw new Error(`content config: ${name} must be a colour like "#343b23"`);
  return value.toLowerCase();
}

function logo(value, uploads) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !LOGO.test(value)) {
    throw new Error('content config: brand.logo must be a picture on the site, for example "/logo.png" (PNG, JPG, WebP or SVG), with no ".." or "//" in it');
  }
  // The owner can delete pictures in the uploads folder, and a missing logo stops the editor being built.
  const folder = uploads.replace(/\/+$/, '');
  if (value.toLowerCase().startsWith(`${folder.toLowerCase()}/`)) throw new Error(`content config: brand.logo must not be in the uploads folder (${folder}): the owner could delete it there`);
  return value;
}

function barText(value, name, max) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`content config: ${name} must be text`);
  if (value.length > max) throw new Error(`content config: ${name} must be ${max} characters or fewer`);
  return value;
}

function bar(value) {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) throw new Error('content config: brand.bar must be { title, note }');
  rejectUnknown(value, BAR_SETTINGS, 'brand.bar');
  const title = barText(value.title, 'brand.bar.title', BAR_TITLE_MAX);
  const note = value.note === undefined ? '' : barText(value.note, 'brand.bar.note', BAR_NOTE_MAX);
  return Object.freeze({ title, note });
}

/**
 * Checks a site's `brand` settings and fills in what was left out.
 * @param {{ logo?: string, color?: string, background?: string, bar?: { title: string, note?: string } }} [config]
 *   `logo` is a picture on the site (shown on the sign-in page, in the editor's corner and on the browser
 *   tab); `color` the brand colour, used for buttons and highlights; `background` a pale colour the pages
 *   are tinted with; `bar` a strip across the top of every screen.
 * @param {string} uploads the address of the site's uploads folder, where the logo may not live
 */
export function defineBrand(config, uploads) {
  if (config !== undefined && config !== null && !isRecord(config)) throw new Error('content config: brand must be a set of settings: { logo, color, background, bar }');
  const given = config ?? {};
  rejectUnknown(given, SETTINGS, 'brand');
  const brand = { logo: logo(given.logo, uploads), color: colour(given.color, 'brand.color'), background: colour(given.background, 'brand.background'), bar: bar(given.bar) };
  if (brand.background && !brand.color) throw new Error('content config: brand.background needs brand.color');
  return Object.freeze(brand);
}

/** @param {string} hex "#rrggbb" @returns {{ h: number, s: number, l: number }} hue in degrees, the others in percent */
export function hslOf(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const spread = max - min;
  const light = (max + min) / 2;
  if (spread === 0) return { h: 0, s: 0, l: Math.round(light * 100) };
  const saturation = spread / (1 - Math.abs(2 * light - 1));
  const sixth = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { h: Math.round(sixth * DEGREES_PER_SIXTH) % 360, s: Math.round(saturation * 100), l: Math.round(light * 100) };
}

/** Red, green and blue, each from 0 to 1. */
function rgbOf({ h, s, l }) {
  const chroma = (1 - Math.abs((2 * l) / 100 - 1)) * (s / 100);
  const part = (n) => {
    const k = (n + h / 30) % 12;
    return l / 100 - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [part(0), part(8), part(4)];
}

const linear = (value) => (value <= SRGB_LINEAR_BELOW ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** How strongly white writing stands out on a colour: 1 (not at all) to 21. */
export function contrastWithWhite(hsl) {
  const luminance = rgbOf(hsl).reduce((sum, part, i) => sum + LUMINANCE_OF[i] * linear(part), 0);
  return (WHITE_LUMINANCE + CONTRAST_OFFSET) / (luminance + CONTRAST_OFFSET);
}

/** The colour, darkened just enough for white writing on it to be easy to read. */
export function readable(hsl) {
  const lightness = Array.from({ length: hsl.l + 1 }, (_, step) => hsl.l - step).find((l) => contrastWithWhite({ ...hsl, l }) >= MIN_CONTRAST);
  return { ...hsl, l: lightness ?? 0 };
}

const css = ({ h, s, l }, opacity = '') => `hsl(${h} ${s}% ${l}%${opacity})`;
const shade = (hsl, by) => ({ ...hsl, l: Math.max(0, Math.min(100, hsl.l + by)) });

/** Buttons, links and the ring around the field being typed in. */
const accentRules = (button, text) => [
  `--sui-primary-accent-color: ${css(button)};`,
  `--sui-primary-accent-color-light: ${css(shade(button, SHADE_STEP))};`,
  `--sui-primary-accent-color-dark: ${css(shade(button, -SHADE_STEP))};`,
  `--sui-primary-accent-color-text: ${css(text)};`,
  `--sui-primary-accent-color-translucent: ${css(button, RING_OPACITY)};`,
  `--sui-primary-accent-color-translucent-light: ${css(button, FAINT_RING_OPACITY)};`,
];

const backgroundRules = ({ h, s }) => BACKGROUND_LIGHTNESS.map((lightness, i) => `--sui-background-color-${i + 1}-hsl: ${h} ${s}% ${lightness}%;`);

/** The tint of the pages: the background colour if one was given, otherwise a soft tint of the brand colour. */
function tintOf(brand) {
  const { h, s } = hslOf(brand.background ?? brand.color);
  // A grey has no hue to lend, so its saturation (none) is kept rather than raised.
  return { h, s: Math.min(s, brand.background ? BACKGROUND_SATURATION_MAX : BACKGROUND_SATURATION_DEFAULT) };
}

/** One set of rules for a theme, whether the person chose it in the editor or their computer did. */
const themeBlock = (theme, rules) => [
  `html:root[data-theme="${theme}"] {\n  ${rules.join('\n  ')}\n}`,
  `@media (prefers-color-scheme: ${theme}) {\n  html:root:not([data-theme]) {\n    ${rules.join('\n    ')}\n  }\n}`,
];

function colourCss(brand) {
  const base = hslOf(brand.color);
  const tint = tintOf(brand);
  const button = readable(base);
  const darkButton = readable({ ...base, l: Math.max(base.l, DARK_THEME_BUTTON_LIGHTNESS) });
  return [
    `html:root { --sui-base-hue: ${tint.h}; }`,
    ...themeBlock('light', [...backgroundRules(tint), ...accentRules(button, button)]),
    ...themeBlock('dark', accentRules(darkButton, { ...base, l: DARK_THEME_TEXT_LIGHTNESS })),
  ];
}

function barCss(brand) {
  const { h, s } = brand.color ? hslOf(brand.color) : { h: 0, s: 0 };
  const ground = css({ h, s: Math.min(s, BAR_SATURATION_MAX), l: BAR_LIGHTNESS });
  return [
    'body { margin: 0; height: 100vh; height: 100dvh; display: flex; flex-direction: column; }',
    `#editor-bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; padding: 8px 16px; background: ${ground}; color: #f5f2ee; font: 14px/1.4 system-ui, sans-serif; }`,
    // `contain: layout` keeps the editor's full-screen parts inside this box, under the bar.
    '#nc-root { flex: 1; min-height: 0; position: relative; contain: layout; }',
  ];
}

/**
 * The stylesheet that gives the editor a site's colours and bar.
 * @param {ReturnType<typeof defineBrand>} brand
 * @returns {string} empty when the site has neither
 */
export function themeCss(brand) {
  const rules = [...(brand.color ? colourCss(brand) : []), ...(brand.bar ? barCss(brand) : [])];
  return rules.length ? `/* Generated from content.config.mjs by content-kit. Do not edit by hand. */\n${rules.join('\n')}\n` : '';
}

/**
 * The bar and, under it, the place the editor fills (Sveltia CMS mounts in #nc-root when it exists).
 * @param {ReturnType<typeof defineBrand>} brand
 * @returns {string} empty when the site has no bar
 */
export function barHtml(brand) {
  if (!brand.bar) return '';
  const note = brand.bar.note ? `<span>${esc(brand.bar.note)}</span>` : '';
  return `<header id="editor-bar"><strong>${esc(brand.bar.title)}</strong>${note}</header>\n    <div id="nc-root"></div>`;
}
