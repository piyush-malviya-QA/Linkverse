"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_plugins_1 = require("@expo/config-plugins");
const withShareIntentFix = (config) => (0, config_plugins_1.withAndroidManifest)(config, (mod) => {
    var _a, _b, _c, _d;
    const application = (_a = mod.modResults.manifest.application) === null || _a === void 0 ? void 0 : _a[0];
    if (!application)
        return mod;
    for (const activity of (_b = application.activity) !== null && _b !== void 0 ? _b : []) {
        for (const filter of (_c = activity['intent-filter']) !== null && _c !== void 0 ? _c : []) {
            for (const action of (_d = filter.action) !== null && _d !== void 0 ? _d : []) {
                if (action.$ && typeof action.$['android:name'] === 'string') {
                    action.$['android:name'] = action.$['android:name'].replace(/^(android\.intent\.action\.){2,}/, 'android.intent.action.');
                }
            }
        }
    }
    return mod;
});
exports.default = withShareIntentFix;
