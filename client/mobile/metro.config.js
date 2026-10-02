const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  transformer: {
    // Inline `require` calls during transform — the single biggest startup win,
    // with zero application code change.
    getTransformOptions: async () => ({transform: {inlineRequires: true}}),
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
