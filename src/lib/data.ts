import { parse } from 'yaml';
import { z } from 'astro/zod';
import type { Lang } from './content';

const navLink = z.strictObject({ Path: z.string(), Badge: z.string().optional() });
const navSeparator = z.strictObject({ Separator: z.literal(true) });
const navExternal = z.strictObject({ Title: z.string(), URL: z.string(), UmamiEvent: z.string() });
const nav = z.array(
  z.union([
    z.strictObject({ Title: z.string(), Dropdown: z.array(z.union([navLink, navSeparator, navExternal])) }),
    z.strictObject({ Path: z.string(), DropdownFromSection: z.literal(true) }),
    z.strictObject({ Path: z.string() }),
  ]),
);

// A boolean renders as a check or a dash, a number or `{ Text }` as written, and a string as the i18n key it names.
const comparisonCell = z.union([z.boolean(), z.number(), z.string(), z.strictObject({ Text: z.string() })]);
const pricingComparison = z.array(
  z.strictObject({
    SectionKey: z.string(),
    Rows: z.array(
      z.strictObject({
        LabelKey: z.string(),
        TooltipKey: z.string().optional(),
        Cryptomator: comparisonCell,
        Community: comparisonCell,
        Standard: comparisonCell,
        Enterprise: comparisonCell,
      }),
    ),
  }),
);

const testimonial = z.strictObject({
  Name: z.string(),
  TwitterHandle: z.string(),
  Image: z.string(),
  ProfileURL: z.string(),
  URL: z.string(),
  Quote: z.string(),
});

const comparisons = z.array(
  z.strictObject({
    Key: z.enum(['generalFeatures', 'securityRelevantFeatures']),
    Content: z.string(),
    Features: z.array(z.strictObject({ Key: z.string(), Content: z.string(), Explanation: z.string().optional() })),
  }),
);
const faq = z
  .array(z.strictObject({ Id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), Question: z.string(), Answer: z.string() }))
  .refine((entries) => new Set(entries.map(({ Id }) => Id)).size === entries.length, 'Each Id must be unique');
const euCountries = z.array(z.strictObject({ code: z.string(), name: z.string() }));
const reception = z.strictObject({ URL: z.string(), LogoURL: z.string(), LogoAlt: z.string(), Quote: z.string() });

// Each data file's schema, by its path below data/ without the extension.
const SCHEMAS: [RegExp, z.ZodType][] = [
  [/^nav$/, nav],
  [/^pricing_comparison$/, pricingComparison],
  [/^testimonials\/[^/]+$/, testimonial],
  [/^(?:en|de)\/comparisons$/, comparisons],
  [/^(?:en|de)\/\w+_faq$/, faq],
  [/^(?:en|de)\/eu_countries$/, euCountries],
  [/^(?:en|de)\/reception\/[^/]+$/, reception],
];

const files = import.meta.glob<string>(['../../data/**/*.yaml', '!../../data/params/**'], { query: '?raw', import: 'default', eager: true });

// Every file is validated when this module loads, whether or not a page reads it.
const values = new Map(
  Object.entries(files).map(([file, source]) => {
    const path = file.replace(/^\.\.\/\.\.\/data\//, '').replace(/\.yaml$/, '');
    const schema = SCHEMAS.find(([pattern]) => pattern.test(path))?.[1];
    if (!schema) {
      throw new Error(`data/${path}.yaml has no schema in src/lib/data.ts`);
    }
    let value: unknown;
    try {
      value = parse(source);
    } catch (error) {
      throw new Error(`data/${path}.yaml is not valid YAML: ${(error as Error).message}`, { cause: error });
    }
    const result = schema.safeParse(value);
    if (!result.success) {
      throw new Error(`data/${path}.yaml does not match its schema:\n${z.prettifyError(result.error)}`);
    }
    return [path, result.data];
  }),
);

export type FaqEntry = z.infer<typeof faq>[number];
export type ComparisonRow = z.infer<typeof pricingComparison>[number]['Rows'][number];

interface SharedData {
  nav: z.infer<typeof nav>;
  pricing_comparison: z.infer<typeof pricingComparison>;
  testimonials: z.infer<typeof testimonial>[];
}

interface LangData {
  comparisons: z.infer<typeof comparisons>;
  eu_countries: z.infer<typeof euCountries>;
  reception: z.infer<typeof reception>[];
  [name: `${string}_faq`]: z.infer<typeof faq>;
}

function read(path: string): unknown {
  if (values.has(path)) {
    return values.get(path);
  }
  const prefix = `${path}/`;
  const folder = [...values.keys()].filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes('/'));
  if (!folder.length) {
    throw new Error(`data/${path}.yaml is missing`);
  }
  return folder.sort().map((key) => values.get(key));
}

/** `hugo.Data.<path>`: `data/<path>.yaml`, else a `data/<path>/` folder of YAML files as a list ordered by base name, as Hugo ranges over a data folder's keys. */
export function sharedData<Path extends keyof SharedData>(path: Path): SharedData[Path] {
  return read(path) as SharedData[Path];
}

/** `hugo.Data.<lang>.<name>`. */
export function langData<Name extends keyof LangData>(lang: Lang, name: Name): LangData[Name] {
  return read(`${lang}/${name}`) as LangData[Name];
}
