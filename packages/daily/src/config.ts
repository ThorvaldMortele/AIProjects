import shipConfig from "../../../ship.config.json";

export interface ShipConfig {
  /** Collection name shown on the hub and in every release's footer. */
  name: string;
  /** Base URL of the api Worker. Empty means offline mode: games work, nothing is sent. */
  apiUrl: string;
  /** The hub that lists every release. */
  hubUrl: string;
  /** Where each release lives, e.g. "https://{slug}.example.com". */
  urlPattern: string;
}

/**
 * ship.config.json, with one override for local work:
 * VITE_API_URL=http://127.0.0.1:8787 points a dev build at `npm run dev:api`.
 */
const envApiUrl: string | undefined = import.meta.env?.VITE_API_URL;

export const config: ShipConfig = { ...shipConfig, apiUrl: envApiUrl ?? shipConfig.apiUrl };

/** Public URL of a release, from ship.config.json's urlPattern. */
export function releaseUrl(slug: string, pattern: string = config.urlPattern): string {
  return pattern.replaceAll("{slug}", slug);
}
