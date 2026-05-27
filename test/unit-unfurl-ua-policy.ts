import './shim';
import { pickUnfurlBotUA } from '../utils/linkPreview';

const FB  = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const TW  = 'Twitterbot/1.0';
const LI  = 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)';
const SL  = 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)';

const cases: Array<[string, string | null, string]> = [
  ['https://www.instagram.com/reels/X/',  FB, 'Instagram → facebookexternalhit'],
  ['https://www.facebook.com/post/123',   FB, 'Facebook → facebookexternalhit'],
  ['https://www.threads.net/@user/post/X', FB, 'Threads → facebookexternalhit'],
  ['https://m.me/foo',                    FB, 'Messenger short → facebookexternalhit'],
  ['https://fb.me/abc',                   FB, 'fb.me → facebookexternalhit'],
  ['https://instagr.am/p/X/',             FB, 'instagr.am → facebookexternalhit'],
  ['https://x.com/user/status/123',       TW, 'x.com → Twitterbot'],
  ['https://twitter.com/user/status/123', TW, 'twitter.com → Twitterbot'],
  ['https://www.linkedin.com/in/foo',     LI, 'LinkedIn → LinkedInBot'],
  ['https://slack.com/foo',               SL, 'Slack → Slackbot'],
  ['https://www.youtube.com/watch?v=x',   null, 'YouTube → no bot UA (default Cronet path)'],
  ['https://en.wikipedia.org/wiki/X',     null, 'Wikipedia → no bot UA'],
  ['https://example.com/foo',             null, 'arbitrary site → no bot UA'],
];

let failed = 0;
for (const [url, expected, label] of cases) {
  const got = pickUnfurlBotUA(url);
  if (got !== expected) {
    console.error(`FAIL: ${label}\n  url=${url}\n  got=${got}\n  expected=${expected}`);
    failed++;
  } else {
    console.log(`ok: ${label}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall unfurl-UA-policy tests pass');
