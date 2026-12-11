// Builds the documentation site (https://nenkan.github.io/css/) into _site/.
//
// Each component is one file in docs/site/sections/, read in file-name order.
// A section starts with `<!-- title: Name -->`, then any HTML (the description),
// and `<example title="...">...</example>` blocks (`<example title="..." tall>`
// gives the preview room for fixed-position components such as the modal). Every example is written
// once and shown twice: rendered with the stylesheet built from this commit,
// and as its HTML source. Run `npm run build:docs` (it builds dist/ first).
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteSource = path.join(repositoryRoot, 'docs', 'site');
const sectionsDirectory = path.join(siteSource, 'sections');
const outputDirectory = path.join(repositoryRoot, '_site');

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Removes the indentation every line shares, and blank lines at either end.
function dedent(text) {
  const lines = text.replace(/^\s*\n/, '').replace(/\n\s*$/, '').split('\n');
  const indents = lines
    .filter((line) => line.trim() !== '')
    .map((line) => line.match(/^ */)[0].length);
  const commonIndent = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map((line) => line.slice(commonIndent)).join('\n');
}

function renderExample(sectionId, title, markup, index, isTall) {
  const source = dedent(markup);
  const headingId = `${sectionId}-example-${index + 1}`;
  return `
        <div class="docs-example">
          <h3 class="docs-example__title" id="${headingId}">${escapeHtml(title)}</h3>
          <div class="docs-example__preview${isTall ? ' docs-example__preview--tall' : ''}">
${source}
          </div>
          <pre class="docs-example__code" aria-label="HTML for ${escapeHtml(title)}"><code>${escapeHtml(source)}</code></pre>
        </div>`;
}

async function readSection(fileName) {
  const content = await readFile(path.join(sectionsDirectory, fileName), 'utf8');
  const titleMatch = content.match(/^<!--\s*title:\s*(.+?)\s*-->/);
  if (!titleMatch) {
    throw new Error(`${fileName} must start with <!-- title: Name -->`);
  }
  const id = fileName.replace(/^\d+-/, '').replace(/\.html$/, '');
  let exampleIndex = 0;
  const body = content
    .slice(titleMatch[0].length)
    .replace(/<example title="([^"]*)"( tall)?>([\s\S]*?)<\/example>/g, (_match, title, tall, markup) => {
      const rendered = renderExample(id, title, markup, exampleIndex, Boolean(tall));
      exampleIndex += 1;
      return rendered;
    });
  return { id, title: titleMatch[1], body: body.trim() };
}

// A short hash of the file's content for its link (`site.css?v=<hash>`), so
// browsers fetch a stylesheet again as soon as it changes. It goes in the query
// and not in the file name because each GitHub Pages deploy deletes the old
// files: a page still cached from before a deploy would lose its styles.
async function hashFile(filePath) {
  const content = await readFile(filePath);
  return createHash('sha256').update(content).digest('hex').slice(0, 12);
}

async function main() {
  const packageJson = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'));
  const fileNames = (await readdir(sectionsDirectory)).filter((name) => name.endsWith('.html')).sort();
  const sections = [];
  for (const fileName of fileNames) {
    sections.push(await readSection(fileName));
  }

  const siteStylesheet = path.join(siteSource, 'site.css');
  // The stylesheet these docs demonstrate, built from this commit.
  const nenkanStylesheet = path.join(repositoryRoot, 'dist', 'index.css');

  const template = await readFile(path.join(siteSource, 'index.template.html'), 'utf8');
  const navigation = sections
    .map((section) => `          <li><a href="#${section.id}">${escapeHtml(section.title)}</a></li>`)
    .join('\n');
  const content = sections
    .map((section) => `
      <section class="docs-section" aria-labelledby="${section.id}">
        <h2 id="${section.id}">${escapeHtml(section.title)}</h2>
        ${section.body}
      </section>`)
    .join('\n');
  const html = template
    .replaceAll('{{version}}', escapeHtml(packageJson.version))
    .replace('{{nenkanCssHash}}', await hashFile(nenkanStylesheet))
    .replace('{{siteCssHash}}', await hashFile(siteStylesheet))
    .replace('{{navigation}}', navigation)
    .replace('{{content}}', content);

  await rm(outputDirectory, { recursive: true, force: true });
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, 'index.html'), html);
  await copyFile(siteStylesheet, path.join(outputDirectory, 'site.css'));
  await copyFile(nenkanStylesheet, path.join(outputDirectory, 'nenkan.css'));
  // GitHub Pages: serve files as they are (no Jekyll processing).
  await writeFile(path.join(outputDirectory, '.nojekyll'), '');
  console.log(`Built _site/ for @nenkan/css ${packageJson.version}: ${sections.length} sections.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
