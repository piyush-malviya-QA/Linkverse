export function extractUrl(text: string): string | null {
  const httpMatch = text.match(/https?:\/\/[^\s]+/);
  if (httpMatch) {
    return httpMatch[0].replace(/[.,)>\]'"!?]+$/, "");
  }

  const wwwMatch = text.match(/(?:^|\s)(www\.[^\s]+\.[^\s]+)/);
  if (wwwMatch) {
    return "https://" + wwwMatch[1].replace(/[.,)>\]'"!?]+$/, "");
  }

  return null;
}