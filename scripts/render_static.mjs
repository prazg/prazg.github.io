/**
 * Writes the tool list, research path, publications preview, Nepal cards and skyline into index.html,
 * between the "static:" markers. Run after editing js/portalData.js or js/presentation.js:
 *
 *   node scripts/render_static.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORY_FILTERS, NEPAL_PORTALS, NEURO_AI_APPS, RADIOGENOMICS_REPOS } from '../js/portalData.js';
import { appGroups, nepalCards, publicationRow, researchPath, skylineSvg } from '../js/render.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const publications = JSON.parse(read('data/publications.json')).publications;

const blocks = {
  apps: appGroups(NEURO_AI_APPS, CATEGORY_FILTERS),
  research: researchPath(RADIOGENOMICS_REPOS),
  publications: publications.filter((p) => p.category === 'journal').slice(0, 5).map(publicationRow).join(''),
  nepal: nepalCards(NEPAL_PORTALS),
  skyline: skylineSvg(JSON.parse(read('data/skyline.json')))
};

let html = read('index.html');
for (const [name, markup] of Object.entries(blocks)) {
  const pattern = new RegExp(`(<!-- static:${name} -->)[\\s\\S]*?(<!-- /static:${name} -->)`);
  if (!pattern.test(html)) throw new Error(`index.html has no "static:${name}" markers`);
  html = html.replace(pattern, (_, open, close) => `${open}${markup}\n${close}`);
}
writeFileSync(new URL('index.html', root), html);
console.log(`index.html updated: ${Object.keys(blocks).join(', ')}`);
