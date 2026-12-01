/**
 * Black or white text for a background the owner picked (#RRGGBB): white while it keeps 3:1 contrast, black on
 * light colours. The same rule as the API's App\Support\Colors::textOn() — the site draws what the preview shows.
 */
export function textOn(hex: string): string {
  return contrast(hex, "#FFFFFF") >= 3 ? "#FFFFFF" : "#1F1F1F";
}

/** WCAG relative luminance of #RRGGBB. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours (1…21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (hi + 0.05) / (lo + 0.05);
}

export const isHexColor = (value: string) => /^#[0-9A-F]{6}$/i.test(value);
