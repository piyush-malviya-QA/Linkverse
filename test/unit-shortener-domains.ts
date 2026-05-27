import './shim';
import { isShortenerDomain } from '../utils/urlResolver';

const cases: Array<[string, boolean, string]> = [
  ['https://bit.ly/abc',                true,  'bit.ly (generic, already supported)'],
  ['https://t.co/xyz',                  true,  't.co (Twitter)'],
  ['https://youtu.be/dQw4w9WgXcQ',      true,  'youtu.be (YouTube)'],
  ['https://vm.tiktok.com/ZSjabc/',     true,  'vm.tiktok.com (TikTok)'],
  ['https://vt.tiktok.com/ZSjabc/',     true,  'vt.tiktok.com (TikTok alt)'],
  ['https://instagr.am/p/abc/',         true,  'instagr.am (Instagram)'],
  ['https://fb.me/abc',                 true,  'fb.me (Facebook)'],
  ['https://m.me/abc',                  true,  'm.me (Messenger)'],
  ['https://redd.it/abc',               true,  'redd.it (Reddit)'],
  ['https://pin.it/abc',                true,  'pin.it (Pinterest)'],
  ['https://wp.me/p1-abc',              true,  'wp.me (WordPress)'],
  ['https://www.instagram.com/p/abc/',  false, 'canonical Instagram'],
  ['https://x.com/user/status/123',     false, 'canonical X'],
  ['https://www.youtube.com/watch?v=x', false, 'canonical YouTube'],
  ['https://example.com/foo',           false, 'arbitrary domain'],
  ['https://www.tiktok.com/@scout2015/video/6718335390845095173', false, 'canonical TikTok (regression — subdomain shortener should not flag canonical)'],
];

let failed = 0;
for (const [url, expected, label] of cases) {
  const got = isShortenerDomain(url);
  if (got !== expected) {
    console.error(`FAIL: ${label} — isShortenerDomain('${url}') = ${got}, expected ${expected}`);
    failed++;
  } else {
    console.log(`ok: ${label}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall shortener-domain tests pass');
