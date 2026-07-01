import { Parser, DomHandler } from 'htmlparser2';
import { findAll, getAttributeValue, textContent } from 'domutils';
import type { Element } from 'domhandler';

export interface ParsedBookmark {
  url: string;
  title: string;
  savedAt: string; // ISO
  tags: string[];
  status: 'unread' | 'archived';
}

export interface ParseBookmarkHtmlResult {
  bookmarks: ParsedBookmark[];
  sectionsFound: string[]; // raw <h1> texts seen, for the preview UI
}

function parseDom(html: string): Promise<Element[]> {
  return new Promise((resolve, reject) => {
    const handler = new DomHandler((err, dom) => {
      if (err) reject(err);
      else resolve(dom as Element[]);
    });
    const parser = new Parser(handler, { decodeEntities: true });
    parser.end(html);
  });
}

// Netscape bookmark exports (Pocket, Chrome, Firefox, Safari, Brave, Raindrop,
// Instapaper) are all a flat <DL><p><DT><A ...>...</A> list where <H1>
// section headers and <A> links appear in document order. We walk both tag
// types in one pass and track the most recent <H1> as the "current status" —
// this is what lets a single parser handle Pocket's Unread/Read-Archive
// sections as well as plain browser exports that have no <H1> at all.
export async function parseBookmarkHtml(html: string): Promise<ParseBookmarkHtmlResult> {
  const dom = await parseDom(html);
  const nodes = findAll((node) => node.type === 'tag' && (node.name === 'h1' || node.name === 'a'), dom);

  const bookmarks: ParsedBookmark[] = [];
  const sectionsFound: string[] = [];
  let currentStatus: 'unread' | 'archived' = 'unread';

  for (const node of nodes) {
    if (node.name === 'h1') {
      const text = textContent(node).trim();
      if (text) sectionsFound.push(text);
      currentStatus = /archive/i.test(text) ? 'archived' : 'unread';
      continue;
    }

    const href = getAttributeValue(node, 'href');
    if (!href) continue;

    const rawTitle = textContent(node).trim();
    const timeAdded = getAttributeValue(node, 'time_added');
    const parsedTime = timeAdded ? parseInt(timeAdded, 10) : NaN;
    const savedAt = Number.isFinite(parsedTime)
      ? new Date(parsedTime * 1000).toISOString()
      : new Date().toISOString();

    const rawTags = getAttributeValue(node, 'tags');
    const tags = rawTags
      ? rawTags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    bookmarks.push({
      url: href,
      title: rawTitle || href,
      savedAt,
      tags,
      status: currentStatus,
    });
  }

  return { bookmarks, sectionsFound };
}

// Note: nested <DL> folder structure is walked but folder names are ignored —
// this parser only extracts the flat list of <A> links, it does not map
// bookmark folders onto Linkverse collections.
