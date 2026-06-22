const { withNativeWind } = require('nativewind/metro');
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Handle @/ path aliases (mirrors tsconfig.json paths)
const projectRoot = __dirname;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // lib0's react-native entry depends on isomorphic-webcrypto, whose async
  // init crashes Y.Doc() at module load. Use our synchronous shim instead.
  if (moduleName === 'lib0/webcrypto') {
    return {
      filePath: path.join(projectRoot, 'modules/lib0-webcrypto/index.js'),
      type: 'sourceFile',
    };
  }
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
