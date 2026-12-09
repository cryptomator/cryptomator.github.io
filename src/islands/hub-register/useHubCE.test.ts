import { describe, expect, it } from 'vitest';
import { returnToHubUrl } from './useHubCE';

describe('returnToHubUrl', () => {
  it('hands the Hub its billing session in the query', () => {
    expect(returnToHubUrl('https://hub.test/app/register', 'a b/c')).toBe('https://hub.test/app/register?session=a+b%2Fc');
  });

  it('keeps a query the return URL already has', () => {
    expect(returnToHubUrl('https://hub.test/app/?x=1', 's1')).toBe('https://hub.test/app/?x=1&session=s1');
  });

  it('gives no link for a missing or malformed return URL', () => {
    expect(returnToHubUrl(null, 's1')).toBeNull();
    expect(returnToHubUrl('not a url', 's1')).toBeNull();
  });
});
