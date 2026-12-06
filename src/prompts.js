import fs from 'node:fs';

/**
 * Load src/prompts/<name>.md and replace each {{key}} with vars[key].
 * @param {string} name
 * @param {Record<string, string>} vars
 */
export function render(name, vars) {
  const template = fs.readFileSync(new URL(`./prompts/${name}.md`, import.meta.url), 'utf8');
  return template.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}
