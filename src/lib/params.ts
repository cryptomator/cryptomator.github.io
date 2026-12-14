import { z } from 'astro/zod';
import { parse } from 'yaml';

const files = import.meta.glob<string>('../../data/params/*.yaml', { query: '?raw', import: 'default', eager: true });
const MODES = ['development', 'staging', 'production'] as const;

const banner = z.object({ enabled: z.boolean(), excludePaths: z.array(z.string()) });
const release = z.object({
  version: z.string(),
  filename: z.string(),
  downloadUrl: z.string(),
  signatureUrl: z.string().optional(),
  checksum: z.string(),
  requiredOS: z.string(),
});

const schema = z.strictObject({
  math: z.boolean(),
  anniversaryBanner: banner,
  webinar: z.object({ webinarId: z.string(), banner }),
  salePromotion: z.object({ banner }),
  releases: z.record(z.string(), release),
  apiBaseUrl: z.string(),
  hubManagedDomain: z.string(),
  umamiWebsiteId: z.string(),
  paddleEnableSandbox: z.boolean(),
  paddleToken: z.string(),
  paddleDesktopPriceIds: z.array(z.string()),
  paddleAndroidPriceId: z.string(),
  paddleVendorId: z.number(),
  paddleHubSelfHostedYearlyPriceId: z.string(),
  paddleHubSelfHostedMonthlyPriceId: z.string(),
  paddleHubManagedYearlyPriceId: z.string(),
  paddleHubManagedMonthlyPriceId: z.string(),
  paddleDesktopSalePriceId: z.string().optional(),
  paddleAndroidSalePriceId: z.string().optional(),
  espocrmHubSelfHostedProductId: z.string(),
  espocrmHubManagedProductId: z.string(),
  stripePk: z.string(),
});

export type Params = z.infer<typeof schema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Merges an environment's params over the defaults the way Hugo merges config/<env> over config/_default.
function deepMerge(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...base };
  for (const [key, value] of Object.entries(override)) {
    merged[key] = isRecord(value) && isRecord(merged[key]) ? deepMerge(merged[key], value) : value;
  }
  return merged;
}

function load(name: string): Record<string, unknown> {
  const source = files[`../../data/params/${name}.yaml`];
  if (source === undefined) {
    throw new Error(`data/params/${name}.yaml is missing`);
  }
  try {
    return parse(source) ?? {};
  } catch (error) {
    throw new Error(`data/params/${name}.yaml is not valid YAML: ${(error as Error).message}`, { cause: error });
  }
}

const mode = import.meta.env.MODE;
if (!(MODES as readonly string[]).includes(mode)) {
  throw new Error(`Unknown build mode "${mode}"; expected one of ${MODES.join(', ')}`);
}

export const params: Params = schema.parse(deepMerge(load('default'), load(mode)));
export const isStaging = mode === 'staging';
