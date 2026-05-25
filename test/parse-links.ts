import * as fs from 'fs';

export interface ParsedLink {
  category: string;
  platform: string;
  url: string;
}

export function parseLinksFromMarkdown(filePath: string): ParsedLink[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');

  const links: ParsedLink[] = [];
  let currentCategory = '';
  let inTable = false;
  let headerSeen = false;

  for (const line of lines) {
    const trimmed = line.trim();

    // Detect category headers (## Category Name)
    const categoryMatch = trimmed.match(/^## (.+)$/);
    if (categoryMatch) {
      currentCategory = categoryMatch[1].trim();
      inTable = false;
      headerSeen = false;
      continue;
    }

    // Detect table start (| Platform | URL |)
    if (trimmed.startsWith('|') && trimmed.includes('Platform') && trimmed.includes('URL')) {
      inTable = true;
      headerSeen = false;
      continue;
    }

    // Skip separator line (|----------|-----|)
    if (inTable && !headerSeen && trimmed.startsWith('|') && trimmed.includes('---')) {
      headerSeen = true;
      continue;
    }

    // Parse table rows
    if (inTable && headerSeen && trimmed.startsWith('|')) {
      const parts = trimmed.split('|').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const platform = parts[0];
        const url = parts[1];

        // Validate URL
        try {
          new URL(url);
          links.push({ category: currentCategory, platform, url });
        } catch {
          // Skip invalid URLs
          console.warn(`[parseLinks] skipping invalid URL: ${url} (${platform})`);
        }
      }
      continue;
    }

    // Empty line or non-table line ends the table
    if (trimmed === '' || (!trimmed.startsWith('|') && inTable)) {
      inTable = false;
      headerSeen = false;
    }
  }

  return links;
}
