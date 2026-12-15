import type { JsonFetcher } from '@binday/shared';

const TIMEOUT_MS = 30_000;

/** The backend's JsonFetcher: 30-second timeout, rejects on non-2xx responses. */
export const fetchJson: JsonFetcher = async (url) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  return response.json();
};
