/** A sponsored creative as the client receives it. Never includes targeting or spend data. */
export interface AdCreative {
  id: string;
  advertiser: string;
  headline: string;
  body: string;
  cta: string;
  /** Goes through /api/ads/click, which counts the click and redirects. */
  clickUrl: string;
  /** Contextual targeting: empty means any category. */
  categories: string[];
  isSample: boolean;
}
