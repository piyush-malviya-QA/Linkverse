const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#x27;': "'",
  '&apos;': "'",
};

const ENTITY_RE = /&(?:amp|lt|gt|quot|#039|#x27|apos);/g;
const NUMERIC_ENTITY_RE = /&#(\d+);/g;

export function decodeHtmlEntities(text: string): string {
  if (!text || text.indexOf('&') === -1) return text;
  let result = text.replace(ENTITY_RE, match => ENTITY_MAP[match] ?? match);
  result = result.replace(NUMERIC_ENTITY_RE, (_, code) => String.fromCharCode(parseInt(code, 10)));
  return result;
}
