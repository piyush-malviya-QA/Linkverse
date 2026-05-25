import LinkifyIt from 'linkify-it';

const linkify = new LinkifyIt();

export function extractUrl(text: string): string | null {
  const matches = linkify.match(text);
  if (!matches || matches.length === 0) return null;
  return matches[0].url;
}
