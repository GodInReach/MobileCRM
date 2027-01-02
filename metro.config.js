const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { getEnvHash } = require('./scripts/loadEnv');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  cacheVersion: getEnvHash(),
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
