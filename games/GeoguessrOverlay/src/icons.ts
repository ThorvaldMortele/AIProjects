/**
 * Rank badges and the streak flame. Drawn for this release (CC0), not GeoGuessr's artwork.
 * Tier names match GeoGuessr's ranked tiers; the colors are picked to sit close to GeoGuessr's badges.
 */

export const TIERS = ["Bronze", "Silver", "Gold", "Master", "Champion"] as const;
export type Tier = (typeof TIERS)[number];

const TIER_COLORS: Record<Tier, string> = {
  Bronze: "#d4895a",
  Silver: "#c8d1dc",
  Gold: "#f6c445",
  Master: "#e84a6f", // GeoGuessr's Master badge is a reddish pink
  Champion: "#4fd6f0",
};

export function asTier(value: string | null | undefined): Tier | null {
  return TIERS.find((t) => t.toLowerCase() === value?.trim().toLowerCase()) ?? null;
}

/** Higher is better; -1 when unranked or unknown. */
export function tierIndex(value: string | null | undefined): number {
  const tier = asTier(value);
  return tier ? TIERS.indexOf(tier) : -1;
}

export function tierColor(value: string | null | undefined): string | null {
  const tier = asTier(value);
  return tier ? TIER_COLORS[tier] : null;
}

const SHIELD = "M32 4 L55 11 V29 C55 45 45 55 32 60 C19 55 9 45 9 29 V11 Z";

function chevrons(count: number): string {
  const tops = count === 1 ? [26] : count === 2 ? [20, 32] : [15, 26, 37];
  return tops.map((y) => `<path d="M20 ${y} L32 ${y + 8} L44 ${y} V${y + 6} L32 ${y + 14} L20 ${y + 6} Z"/>`).join("");
}

const EMBLEMS: Record<Tier, string> = {
  Bronze: chevrons(1),
  Silver: chevrons(2),
  Gold: chevrons(3),
  Master: `<path d="M32 17 L35.5 26.2 L45.3 26.7 L37.7 32.9 L40.2 42.3 L32 37 L23.8 42.3 L26.3 32.9 L18.7 26.7 L28.5 26.2 Z"/>`,
  Champion: `<path d="M18 40 L16 22 L25 30 L32 17 L39 30 L48 22 L46 40 Z"/><path d="M18 43 H46 V47 H18 Z"/>`,
};

/** A shield in the tier's color with 1-3 chevrons, a star (Master) or a crown (Champion). */
export function badgeSvg(value: string | null | undefined): string {
  const tier = asTier(value);
  const color = tier ? TIER_COLORS[tier] : "var(--surface-2)";
  const emblem = tier ? EMBLEMS[tier] : `<circle cx="32" cy="31" r="6"/>`;
  return `
    <svg class="ov-badge" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="ov-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity=".45"/>
          <stop offset=".55" stop-color="#fff" stop-opacity="0"/>
          <stop offset="1" stop-color="#000" stop-opacity=".3"/>
        </linearGradient>
      </defs>
      <path d="${SHIELD}" fill="${color}"/>
      <path d="${SHIELD}" fill="url(#ov-shine)"/>
      <path d="${SHIELD}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2"/>
      <g fill="#000" fill-opacity=".38">${emblem}</g>
    </svg>`;
}

export function flameSvg(): string {
  return `
    <svg class="ov-flame-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#ff7a1a" d="M12 1.5c.6 3.2-1 5.3-2.7 7.3C7.6 10.8 6 12.9 6 15.6 6 19.2 8.7 22 12 22s6-2.8 6-6.2c0-2.6-1.2-4.6-2.6-6.2-.1 1.5-.8 2.7-2 3.3.6-3.9-.3-8.3-1.4-11.4z"/>
      <path style="fill: var(--accent)" d="M12 11.5c.4 1.9-.5 3-1.4 4-.7.8-1.3 1.6-1.3 2.8 0 1.8 1.2 3.2 2.7 3.2s2.7-1.4 2.7-3.1c0-1.5-.8-2.7-1.7-3.6-.1.9-.4 1.4-1 1.8.2-1.8.1-3.6 0-5.1z"/>
    </svg>`;
}
