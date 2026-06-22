const { withNativeWind } = require('nativewind/metro');
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Handle @/ path aliases (mirrors tsconfig.json paths)
const projectRoot = __dirname;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('@/')) {
    const relativePath = './' + moduleName.slice(2);
    return context.resolveRequest(
      { ...context, originModulePath: path.join(projectRoot, 'entry.js') },
      relativePath,
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      inlineRequires: true,
    },
  }),
};

module.exports = withNativeWind(config, { input: './app/globals.css' });
