const NAMES: Record<string, string> = {
  US: "United States", SA: "Saudi Arabia", AE: "United Arab Emirates", IR: "Iran", OM: "Oman", YE: "Yemen",
  CN: "China", TW: "Taiwan", JP: "Japan", UA: "Ukraine", RU: "Russia", TR: "Türkiye", FR: "France",
  DE: "Germany", NO: "Norway", DK: "Denmark", CA: "Canada", MX: "Mexico", PA: "Panama", IL: "Israel", GB: "United Kingdom",
};
export function countryName(code: string): string {
  return NAMES[code] ?? code;
}
