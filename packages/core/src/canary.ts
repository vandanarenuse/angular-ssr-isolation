import { randomBytes } from 'node:crypto';

/**
 * Generates a high-entropy synthetic canary token for SSR isolation testing.
 */
export function createCanary(label: string): string {
  const safeLabel =
    label
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'marker';
  const entropy = randomBytes(12).toString('hex');
  return `iso_canary_${safeLabel}_${entropy}`;
}
