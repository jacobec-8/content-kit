// Builds the editing form for Sveltia CMS (https://sveltiacms.app), the editor the site owner uses,
// from the same field definitions the build validates with.
import { EMAIL_FORM_MESSAGE, EMAIL_PATTERN, LINK_FORM_MESSAGE, LINK_PATTERN, UPLOAD_TYPES, tokenFormMessage, tokenPattern } from './fields.mjs';
import { toYaml } from './yaml.mjs';

const HEADER = [
  '# Editing form for Sveltia CMS (https://sveltiacms.app): what the site owner can change, and where.',
  '# Generated from content.config.mjs by content-kit. Do not edit by hand.',
  '',
].join('\n');

/** Files straight off a phone are accepted up to this size; pictures are then resized before saving. */
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** Uploaded photos are converted to WebP no larger than this on either side. */
const MAX_PICTURE_PIXELS = 2400;
const PICTURE_QUALITY = 85;

const FORMAT_BUTTONS = Object.freeze(['bold', 'italic', 'link', 'heading-two', 'heading-three', 'bulleted-list', 'numbered-list']);

const accept = (kind) => UPLOAD_TYPES[kind].map((ext) => `.${ext}`).join(',');

const widgetFor = {
  text: (field) => ({ widget: 'string', ...(field.tokens ? { pattern: [tokenPattern(field.tokens).source, tokenFormMessage(field.tokens)] } : {}), maxlength: field.max }),
  lines: (field) => ({ widget: 'text', maxlength: field.max }),
  // Formatting only: no pictures, code or raw source, so what is saved is plain Markdown.
  richText: () => ({ widget: 'richtext', buttons: [...FORMAT_BUTTONS], editor_components: [], modes: ['rich_text'] }),
  link: (field) => ({ widget: 'string', pattern: [LINK_PATTERN.source, LINK_FORM_MESSAGE], maxlength: field.max }),
  email: (field) => ({ widget: 'string', pattern: [EMAIL_PATTERN.source, EMAIL_FORM_MESSAGE], maxlength: field.max }),
  // A day with no time, saved as chosen in the owner's own time zone. A date that must be filled in
  // starts as the owner's today.
  date: (field) => ({ widget: 'datetime', type: 'date', ...(field.optional ? {} : { default: '{{now}}' }) }),
  // No "enter a web address" or stock photos: a picture or video must be a file in the uploads folder.
  image: () => ({ widget: 'image', accept: accept('image'), choose_url: false }),
  video: () => ({ widget: 'file', accept: accept('video'), choose_url: false }),
  choice: (field) => ({ widget: 'select', options: field.values.map(({ value, label }) => ({ value, label })) }),
  toggle: () => ({ widget: 'boolean', default: false }),
  group: (field) => ({ widget: 'object', fields: field.fields.map(formField) }),
};

/** A tick box is never "missing", and an optional field may be left blank; everything else is required. */
const isRequired = (field) => field.kind !== 'toggle' && field.optional !== true;

function listOf(field) {
  const list = { widget: 'list', min: field.list.min, max: field.list.max, ...(field.itemLabel ? { label_singular: field.itemLabel } : {}) };
  if (field.kind === 'group') return { ...list, ...(field.summary ? { summary: `{{${field.summary}}}` } : {}), fields: field.fields.map(formField) };
  return { ...list, field: { name: 'item', label: field.itemLabel ?? field.label, ...widgetFor[field.kind](field) } };
}

/** @param {import('./fields.mjs').Field} field */
function formField(field) {
  return {
    name: field.name,
    label: field.label,
    ...(field.description ? { hint: field.description } : {}),
    ...(isRequired(field) ? {} : { required: false }),
    ...(field.list ? listOf(field) : widgetFor[field.kind](field)),
  };
}

/** The fixed screens: one sidebar section per group of content files that has any. */
const fileSections = (site) =>
  Object.entries(site.groups)
    .map(([group, label]) => ({
      name: group,
      label,
      editor: { preview: false },
      files: site.files.filter((file) => file.group === group).map(({ name, label: screen, path, fields }) => ({ name, label: screen, file: path, fields: fields.map(formField) })),
    }))
    .filter((collection) => collection.files.length > 0);

/** The editor's list of a folder opens sorted by the folder's `sort` field; the title can be sorted by too. */
function sortOrder({ sort, title }) {
  if (!sort) return [title];
  const chosen = { field: sort.field, default_sort: sort.newestFirst ? 'desc' : 'asc' };
  return sort.field === title ? [chosen] : [chosen, title];
}

/** A ready-made view: the entries whose field has exactly this value. */
const viewFilter = ({ label, field, is }) => ({ label, field, pattern: typeof is === 'string' ? `^${is.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$` : is });

/** A folder of entries: a sidebar section where the owner adds, edits and deletes entries. */
const folderSection = (folder) => ({
  name: folder.name,
  label: folder.label,
  label_singular: folder.itemLabel,
  folder: folder.path,
  format: 'json',
  create: folder.add,
  delete: folder.remove,
  // A new entry's file is named after this field, and the list shows it.
  identifier_field: folder.title,
  summary: (folder.summary ?? [folder.title]).map((name) => `{{${name}}}`).join(' · '),
  sortable_fields: sortOrder(folder),
  ...(folder.filters ? { view_filters: folder.filters.map(viewFilter) } : {}),
  editor: { preview: false },
  fields: folder.fields.map(formField),
});

/** New files are named in plain lower-case letters and numbers, so their names work as web addresses. */
const ENTRY_NAMES = Object.freeze({ encoding: 'ascii', clean_accents: true });

/**
 * @param {ReturnType<typeof import('./site.mjs').defineSite>} site
 * @returns the form as plain data (see https://sveltiacms.app/en/docs)
 */
export function editorFormData(site) {
  return {
    backend: { name: 'github', repo: site.editor.repo, branch: site.editor.branch, auth_type: 'additions', base_url: site.editor.loginUrl },
    media_folder: `/${site.media.input}`,
    public_folder: site.media.output,
    media_libraries: {
      default: {
        config: {
          slugify_filename: true,
          max_file_size: MAX_UPLOAD_BYTES,
          transformations: { raster_image: { format: 'webp', quality: PICTURE_QUALITY, width: MAX_PICTURE_PIXELS, height: MAX_PICTURE_PIXELS } },
        },
      },
      stock_assets: { providers: [] },
    },
    output: { json: { indent_style: 'space', indent_size: 2 } },
    // What the editor calls itself, and the logo it shows, instead of "Sveltia CMS" and its own.
    ...(site.name ? { app_title: `${site.name} website editor` } : {}),
    ...(site.brand?.logo ? { logo: { src: site.brand.logo } } : {}),
    ...(site.folders.length ? { slug: { ...ENTRY_NAMES } } : {}),
    collections: [...fileSections(site), ...site.folders.map(folderSection)],
  };
}

/** @param {Parameters<typeof editorFormData>[0]} site @returns {string} the full text of config.yml */
export const editorForm = (site) => `${HEADER}${toYaml(editorFormData(site))}`;
