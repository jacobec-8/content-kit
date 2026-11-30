// A minimal YAML writer for the editor's form (config.yml): maps, lists of maps, and lists of plain values. Strings are
// always written as JSON strings, which YAML reads as double-quoted text, so no value needs escaping
// rules of its own.

const isPlain = (value) => value === null || typeof value !== 'object';
const isPlainList = (value) => Array.isArray(value) && value.every(isPlain);
const plain = (value) => (typeof value === 'string' ? JSON.stringify(value) : String(value));

/** @returns {string[]} */
function mapLines(map, indent) {
  const pad = ' '.repeat(indent);
  return Object.entries(map).flatMap(([key, value]) => {
    if (isPlain(value)) return [`${pad}${key}: ${plain(value)}`];
    if (isPlainList(value)) return [`${pad}${key}: [${value.map(plain).join(', ')}]`];
    return [`${pad}${key}:`, ...nodeLines(value, indent + 2)];
  });
}

/** @returns {string[]} */
function listLines(list, indent) {
  const pad = ' '.repeat(indent);
  return list.flatMap((item) => {
    const [first, ...rest] = mapLines(item, indent + 2);
    return [`${pad}- ${first.trimStart()}`, ...rest];
  });
}

const nodeLines = (value, indent) => (Array.isArray(value) ? listLines(value, indent) : mapLines(value, indent));

/**
 * @param {Record<string, unknown>} data nested maps, lists of maps and lists of plain values
 * @returns {string} YAML text ending in a newline
 */
export const toYaml = (data) => `${mapLines(data, 0).join('\n')}\n`;
