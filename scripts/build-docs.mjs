// Builds the documentation site (https://nenkan.github.io/css/) into _site/.
//
// Every page uses docs/site/page.template.html. The home page's content is
// docs/site/home.html. Each component is one file in docs/site/sections/, read
// in file-name order, and gets its own page: 01-button.html becomes button/.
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
          <h2 class="docs-example__title" id="${headingId}">${escapeHtml(title)}</h2>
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
  return { id, fileName, title: titleMatch[1], body: body.trim() };
}

// A short hash of the file's content for its link (`site.css?v=<hash>`), so
// browsers fetch a stylesheet again as soon as it changes. It goes in the query
// and not in the file name because each GitHub Pages deploy deletes the old
// files: a page still cached from before a deploy would lose its styles.
async function hashFile(filePath) {
  const content = await readFile(filePath);
  return createHash('sha256').update(content).digest('hex').slice(0, 12);
}

// Replaces each {{name}} in the template with its value.
function fillTemplate(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(`No value for {{${name}}} in the template`);
    }
    return values[name];
  });
}

// `root` is the relative path from the page to the site's home ('./' or '../').
function renderNavigation(sections, root, currentId) {
  const links = [{ id: '', title: 'Getting started' }, ...sections];
  return links
    .map(({ id, title }) => {
      const href = id === '' ? root : `${root}${id}/`;
      const current = id === currentId ? ' aria-current="page"' : '';
      return `          <li><a href="${href}"${current}>${escapeHtml(title)}</a></li>`;
    })
    .join('\n');
}

// The docs used to be one page, so old links such as `/css/#button` and
// `/css/#button-example-1` arrive at the home page. Send them on.
function renderOldLinkRedirect(sections) {
  return `    <script>
      const componentIds = ${JSON.stringify(sections.map((section) => section.id))};
      const anchor = location.hash.slice(1);
      const componentId = componentIds.find((id) => anchor === id || anchor.startsWith(id + '-example-'));
      if (componentId) {
        location.replace(componentId + '/' + (anchor === componentId ? '' : location.hash));
      }
    </script>
`;
}

async function main() {
  const packageJson = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'));
  const version = escapeHtml(packageJson.version);
  const fileNames = (await readdir(sectionsDirectory)).filter((name) => name.endsWith('.html')).sort();
  const sections = [];
  for (const fileName of fileNames) {
    sections.push(await readSection(fileName));
  }

  const siteStylesheet = path.join(siteSource, 'site.css');
  // The stylesheet these docs demonstrate, built from this commit.
  const nenkanStylesheet = path.join(repositoryRoot, 'dist', 'index.css');

  const template = await readFile(path.join(siteSource, 'page.template.html'), 'utf8');
  const homeContent = await readFile(path.join(siteSource, 'home.html'), 'utf8');
  const sharedValues = {
    version,
    nenkanCssHash: await hashFile(nenkanStylesheet),
    siteCssHash: await hashFile(siteStylesheet),
  };

  await rm(outputDirectory, { recursive: true, force: true });
  await mkdir(outputDirectory, { recursive: true });

  const homePage = fillTemplate(template, {
    ...sharedValues,
    title: `Nenkan CSS ${version}: components and helpers`,
    description: 'Documentation for @nenkan/css, the stylesheet shared by Nenkan applications: buttons, forms, notices, panels, tables, pagination, layout and helper classes, with live examples.',
    path: '',
    root: './',
    headScript: renderOldLinkRedirect(sections),
    source: 'home.html',
    navigation: renderNavigation(sections, './', ''),
    content: fillTemplate(homeContent, { version }),
  });
  await writeFile(path.join(outputDirectory, 'index.html'), homePage);

  for (const section of sections) {
    const title = escapeHtml(section.title);
    const page = fillTemplate(template, {
      ...sharedValues,
      title: `${title} · Nenkan CSS ${version}`,
      description: `${title} in @nenkan/css: live examples with their HTML.`,
      path: `${section.id}/`,
      root: '../',
      headScript: '',
      source: `sections/${section.fileName}`,
      navigation: renderNavigation(sections, '../', section.id),
      content: `
      <section class="docs-section" aria-labelledby="${section.id}">
        <h1 id="${section.id}">${title}</h1>
        ${section.body}
      </section>`,
    });
    await mkdir(path.join(outputDirectory, section.id));
    await writeFile(path.join(outputDirectory, section.id, 'index.html'), page);
  }

  await copyFile(siteStylesheet, path.join(outputDirectory, 'site.css'));
  await copyFile(nenkanStylesheet, path.join(outputDirectory, 'nenkan.css'));
  // GitHub Pages: serve files as they are (no Jekyll processing).
  await writeFile(path.join(outputDirectory, '.nojekyll'), '');
  console.log(`Built _site/ for @nenkan/css ${packageJson.version}: the home page and ${sections.length} component pages.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
