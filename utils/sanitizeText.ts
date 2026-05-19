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

export function decodeHtmlEntities(text: string): string {
  if (!text || text.indexOf('&') === -1) return text;
  return text.replace(ENTITY_RE, match => ENTITY_MAP[match] ?? match);
}
