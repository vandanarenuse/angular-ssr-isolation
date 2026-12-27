import { randomBytes } from 'node:crypto';

const MAX_LABEL_LENGTH = 48;

/**
 * Generates a high-entropy synthetic canary token for SSR isolation testing.
 */
export function createCanary(label: string): string {
  const raw = typeof label === 'string' ? label : '';
  const safeLabel =
    raw
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX_LABEL_LENGTH)
      .replace(/-+$/g, '') || 'marker';
  const entropy = randomBytes(12).toString('hex');
  return `iso_canary_${safeLabel}_${entropy}`;
}
