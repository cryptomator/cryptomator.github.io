![](https://github.com/cryptomator/cryptomator.github.io/workflows/GitHub%20Pages/badge.svg)

# Usage

## Requirements

- Node.js (the version in `.nvmrc`)
- pnpm
- Font Awesome Pro auth token, configured once outside the repo with
  `pnpm config set //npm.fontawesome.com/:_authToken <token>` (pnpm does not read
  credentials from the project `.npmrc`)

## Building

The site is built with [Astro](https://astro.build/). The `packageManager` field in
`package.json` pins the pnpm version; enable Corepack (`corepack enable`) once on your
machine and it will auto-provision the right pnpm release on first use.

1. `pnpm install`
1. run Astro
   - for local development run `pnpm dev` (http://localhost:1313/)
   - for a production build run `pnpm build` (output in `dist/prod`)
   - for a staging build run `pnpm build:staging` (output in `dist/staging`)
   - to test a build against a local api, run `pnpm build:development` and serve it with `pnpm preview --outDir dist/development`. The api's CORS allows only `http://localhost:1313`, so stop `pnpm dev` first, or preview falls back to another port
   - to serve a build locally run `pnpm preview --outDir dist/prod`
1. before pushing, run the checks CI runs: `pnpm lint`, `pnpm format:check`, `pnpm check` and `pnpm test`. `pnpm lint:fix` and `pnpm format` apply the lint and format fixes. The pre-commit hook that `pnpm install` sets up lints and formats the staged files

### Update policy

Due to supply chain attacks, brand-new dependency upgrades are held back until the set cooldown in `pnpm-workspace.yaml` elapses. For an urgent exemption, add the package to `minimumReleaseAgeExclude`.

Routine upgrades land via Dependabot PRs (see `.github/dependabot.yml`); don't run `pnpm up --latest` on `develop` or `main` — review the Dependabot PR or open a PR with explicit version pins.

## Optional Dependencies for Size Optimizations

### Font Subsets

To create subsets of font files, e.g. when we know only very few characters are required to render the title of the page "CRYPTOMATOR HUB":

1. First install `pip install fonttools brotli`
2. `pyftsubset quicksand-bold.woff2 --text="CRYPTOMATOR HUB" --verbose --flavor=woff2 --output-file=quicksand-bold.reduced.woff2`

### Image Conversions

Using WebP (for smaller images) or AVIF (for >80 kiB due to larger overhead) may yield in better compression. [Here](https://www.reddit.com/r/AV1/comments/aabqdc/lossless_compression_test_png_vs_webp_vs_avif/) is a (rather old) comparison benchmark. However, we need to test the best format ourselves.

- `brew install libavif` (see [GitHub Project Page](https://github.com/AOMediaCodec/libavif?tab=readme-ov-file#installation) for other installation methods)
  - Example (lossless): `avifenc -l input.png output.avif`
  - Example (lossy): `avifenc --qcolor 70 --qalpha 100 --depth 8 input.png output.avif`
  - Example (lossy, mostly transparent image): `avifenc --qcolor 60 --qalpha 50 --depth 10 -s 0 input.png output.avif`
  - Alpha is coded separately. For an image with large transparent areas, `--qalpha 100` can be most of the file, and a lower `--qalpha` (around 50) shrinks it several times over with no visible difference. Speed `-s 0` is slow but gives the smallest file.
- `brew install libwebm`
  - Example (lossless): `cwebp -preset drawing -lossless -z 6 -metadata all input.png -o output.webp`
  - Example (lossy): `cwebp -preset drawing -q 90 -alpha_q 100 -metadata all input.png -o output.webp`
- `brew install optipng`
  - Example: `optipng -o3 image.png`

> [!TIP]
> If you see color banding in lossy conversions, try avif with 10 bit color depth.
