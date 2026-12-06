/**
 * Parse the outermost {...} object found in free-form text. Throws if there is none or it is invalid.
 * @param {string} text
 */
export function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in output');
  return JSON.parse(text.slice(start, end + 1));
}
