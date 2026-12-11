# Nenkan CSS

## Installation

```sh
npm install @nenkan/css
```

The package is on [npmjs.com](https://www.npmjs.com/package/@nenkan/css) and [GitHub Packages](https://github.com/nenkan/css/pkgs/npm/css). To install from GitHub Packages instead, add this to your project's `.npmrc` (it needs a GitHub token with `read:packages`):

```
@nenkan:registry=https://npm.pkg.github.com
```

If you want to include the Sass version:

```js
import '@nenkan/css'
```

If you want to use the compiled CSS version:

```js
import '@nenkan/css/dist/index.css'
```

Or, for a quick page with no build step, load it from a CDN (pin the version):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@nenkan/css@0.25.1/dist/index.css">
```

Documentation with live examples of every component: https://nenkan.github.io/css/

## Documentation site

The docs live in `docs/site/`: `home.html` is the home page, and each file in `docs/site/sections/` becomes a component's own page (`01-button.html` is published at `/css/button/`), with `<example>` blocks that are shown both rendered and as HTML. Preview them with:

```sh
npm run build:docs   # builds dist/ and _site/
npx serve _site
```

To publish them to GitHub Pages, run the "Deploy docs to GitHub Pages" workflow by hand (`gh workflow run pages.yml -R nenkan/css`, or "Run workflow" in the Actions tab). It doesn't run on push, to save GitHub Actions minutes, so run it after changing the docs or releasing a new version.

## Deployment

Bump the `version` property in package.json. Make sure to update any other relevant files where a new version should be specified. Then, commit that and tag that commit with the version in the format: `vX.Y.Z`, where X is the major version, Y the minor version, and Z the patch version. For example: `v0.8.0`.

```sh
git tag -a v0.8.0

git push --tags
```

Then publish. Each command builds `dist/` first:

```sh
npm run publish:github   # GitHub Packages (the .npmrc in this repo points @nenkan there)
npm run publish:npm      # npmjs.com, as a public package
```

`publish:npm` needs `npm login --registry=https://registry.npmjs.org` once, as a maintainer of `@nenkan/css` on npmjs.com (`nbkhope`). The published files are the Sass sources and `dist/` (`files` in package.json).
