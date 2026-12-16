import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Not coerced: the parser turns a timestamp into a `Date` that has lost its offset, so `sourceOf` re-reads the written value.
const date = z.union([z.date(), z.string()]);
const build = z.strictObject({ render: z.union([z.boolean(), z.literal('never')]).optional(), list: z.enum(['local', 'never']).optional() });

// Hugo's front matter, every key optional and without defaults, so a section's `cascade` can still fill them in.
const schema = z.strictObject({
  title: z.string().optional(),
  description: z.string().optional(),
  slug: z.string().optional(),
  url: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  date: date.optional(),
  publishDate: date.optional(),
  lastmod: date.optional(),
  draft: z.boolean().optional(),
  build: build.optional(),
  cascade: z.strictObject({ build: build.optional() }).optional(),
  weight: z.number().optional(),
  prio: z.number().optional(),
  ogimage: z.strictObject({ relsrc: z.string(), width: z.number(), height: z.number() }).optional(),
  math: z.boolean().optional(),
  darkNav: z.boolean().optional(),
  hubNav: z.boolean().optional(),
  flushHero: z.boolean().optional(),

  // Blog posts
  summary: z.string().optional(),
  tags: z.array(z.string()).optional(),
  author: z.string().optional(),
  authorimg: z.string().optional(),
  authorlink: z.string().optional(),
  fediversecreator: z.string().optional(),
  notice: z.string().optional(),
  discourseEmbedUrl: z.string().optional(),
  disableComments: z.boolean().optional(),

  // Cards and calls to action
  cardicon: z.string().optional(),
  cardimage: z.string().optional(),
  cardtext: z.string().optional(),
  cardtitle: z.string().optional(),
  comingsoon: z.boolean().optional(),
  ctabutton: z.string().optional(),
  ctalink: z.string().optional(),
  ctatext: z.string().optional(),
  ctatitle: z.string().optional(),
  faIcon: z.string().optional(),
  img: z.string().optional(),
  img2x: z.string().optional(),

  // Section children rendered inside their parent page
  anchor: z.string().optional(),
  partial: z.string().optional(),
  tabHash: z.string().optional(),
  hint: z.string().optional(),
  paypalHostedButtonId: z.string().optional(),
  fdroidMainRepoImageUrl: z.string().optional(),

  // Download platforms
  buttonLabel: z.string().optional(),
  release: z.string().optional(),
  screenshot: z.string().optional(),
  screenshot2x: z.string().optional(),

  // Comparisons
  comparison: z
    .strictObject({
      header: z.string(),
      footer: z.string(),
      generalFeatures: z.record(z.string(), z.string()),
      securityRelevantFeatures: z.record(z.string(), z.string()),
    })
    .optional(),

  // Solutions
  faq_key: z.templateLiteral([z.string(), '_faq']).optional(),
  hero_title: z.string().optional(),
  hero_description: z.string().optional(),
  use_cases_title: z.string().optional(),
  use_cases_subtitle: z.string().optional(),
  use_cases: z
    .array(z.strictObject({ title: z.string(), description: z.string(), icon: z.string().optional(), features: z.array(z.string()).optional() }))
    .optional(),
  key_features_title: z.string().optional(),
  key_features_subtitle: z.string().optional(),
  key_features: z
    .array(
      z.strictObject({
        title: z.string(),
        description: z.string(),
        image: z.string().optional(),
        image_alt: z.string().optional(),
        details: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  white_paper: z.string().optional(),
  success_stories_show: z.boolean().optional(),
  success_stories_title: z.string().optional(),
  success_stories_subtitle: z.string().optional(),
  success_stories: z
    .array(
      z.strictObject({
        title: z.string(),
        description: z.string(),
        comingsoon: z.boolean().optional(),
        image: z.string().nullable().optional(),
        image_alt: z.string().optional(),
      }),
    )
    .optional(),

  // Success stories
  company: z.string().optional(),
  company_size: z.string().optional(),
  industry: z.string().optional(),
  location: z.string().optional(),
  hero_image: z.string().optional(),
  hero_image_alt: z.string().optional(),
  hero_image_company_logo: z.string().optional(),
  quote: z.string().optional(),
  quote_author: z.string().optional(),
  sections: z
    .array(z.strictObject({ title: z.string(), anchor: z.string().optional(), content: z.string(), bullets: z.array(z.string()).optional() }))
    .optional(),
  pdf_download: z.string().optional(),

  // White papers
  whitePaperId: z.string().optional(),
});

const content = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './content',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
    // Skips the loader's own render, which nothing reads: pages render the body with `renderEntry`.
    deferRender: true,
  }),
  schema,
});

export const collections = { content };
