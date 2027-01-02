const { loadEnv, getEnvHash } = require('./scripts/loadEnv');

function injectEnvPlugin({ types: t }) {
  return {
    name: 'inject-local-env',
    visitor: {
      MemberExpression(path) {
        if (
          path.node.object.type === 'MemberExpression' &&
          path.node.object.object.type === 'Identifier' &&
          path.node.object.object.name === 'process' &&
          path.node.object.property.type === 'Identifier' &&
          path.node.object.property.name === 'env' &&
          path.node.property.type === 'Identifier'
        ) {
          const key = path.node.property.name;
          const env = loadEnv();
          if (Object.prototype.hasOwnProperty.call(env, key)) {
            path.replaceWith(t.stringLiteral(String(env[key])));
          }
        }
      },
    },
  };
}

module.exports = api => {
  api.cache.using(() => getEnvHash());
  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [injectEnvPlugin],
  };
};
