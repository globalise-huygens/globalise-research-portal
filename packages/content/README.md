# content

Turns the editorial pages of the [content repo](https://github.com/globalise-huygens/globalise-portal-content) into json for the portal. Markdown is written with yaml front matter and pushed to the globalise-research-content repo. The globalise-research-portal uses this repo as an optional submodule. Every page is checked and converted one by one: a page with errors is skipped and reported, the rest is built. The build fails on an error, use `--force` to continue.

## Development and build

Run from the repo root:

```shell
pnpm content:init
pnpm content:build [--force]
```

Moving to newer content commit:

```shell
pnpm content:fetch
pnpm content:checkout <hash>
git diff HEAD content
```

Output is created in `packages/app/dist/content/`:

- `index.json`: the meta of all built pages
- `pages/<slug>.json`: meta and body of one page
- `assets/`: the assets of the content repo, when it has them; the app serves its images at `/assets/...`
- `report/errors.json`: every error with its location from the repo root, when there are errors; these pages were skipped
- `report/warnings.json`: every warning with its location from the repo root, when there are warnings; these pages were built

The app reads the output at runtime from the path in `GLOBALISE_CONTENT` and shows an index at `/content`.

The home page prioritizes research guides with `featured: true`, filling up to
four cards with other guides when needed. A selected guide with a `hero.src`
appears first; if none has an image, the first card uses a solid color.

Requires Node 22.18 or later to run TypeScript directly
