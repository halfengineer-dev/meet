const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const appRoot = __dirname;
const jitsiSdkRoot = path.resolve(appRoot, '../../react-native-sdk');
const appNodeModules = path.resolve(appRoot, 'node_modules');
const appSrcRoot = path.resolve(appRoot, 'src');
const optionalStubPath = path.resolve(appSrcRoot, 'stubs/optionalSdkStubs.ts');

const STUBBED_OPTIONAL_MODULES = new Set([
  '@amplitude/analytics-core',
  '@amplitude/analytics-react-native',
  '@giphy/react-native-sdk',
  '@react-native-google-signin/google-signin',
]);

const defaultConfig = getDefaultConfig(appRoot);
const {
  resolver: { sourceExts, assetExts },
} = defaultConfig;

const config = {
  watchFolders: [jitsiSdkRoot],
  transformer: {
    babelTransformerPath: require.resolve('react-native-svg-transformer'),
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
  resolver: {
    assetExts: assetExts.filter(ext => ext !== 'svg'),
    sourceExts: [...sourceExts, 'svg'],
    nodeModulesPaths: [appNodeModules],
    resolveRequest: (context, moduleName, platform) => {
      if (STUBBED_OPTIONAL_MODULES.has(moduleName)) {
        return { type: 'sourceFile', filePath: optionalStubPath };
      }
      if (moduleName.startsWith('@/')) {
        const mapped = path.join(appSrcRoot, moduleName.slice(2));
        return context.resolveRequest(context, mapped, platform);
      }
      return context.resolveRequest(context, moduleName, platform);
    },
    extraNodeModules: new Proxy(
      {
        '@jitsi/react-native-sdk': jitsiSdkRoot,
      },
      {
        get: (target, name) => {
          if (typeof name === 'string' && name in target) {
            return target[name];
          }
          return path.join(appNodeModules, String(name));
        },
      },
    ),
  },
};

module.exports = mergeConfig(defaultConfig, config);
