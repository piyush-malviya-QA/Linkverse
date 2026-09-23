// i18next replacement. Returns the key so assertions can spot a fallback title
// ("notifications.fallbackTitle") without depending on translated copy.
const i18n = {
  t: (key, params) => {
    let out = key;
    if (params) for (const [k, v] of Object.entries(params)) out = out.replace(`{{${k}}}`, String(v));
    return out;
  },
  use: () => i18n,
  init: async () => {},
  changeLanguage: async () => {},
  language: 'en',
};
module.exports = i18n;
module.exports.default = i18n;
