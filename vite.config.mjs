import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { loadEnv } = require('./scripts/loadEnv');

const env = loadEnv();
const envDefines = Object.fromEntries(
  Object.entries(env).map(([key, value]) => [
    `process.env.${key}`,
    JSON.stringify(value),
  ]),
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'react-native': 'react-native-web',
    },
    extensions: [
      '.web.tsx',
      '.web.ts',
      '.web.jsx',
      '.web.js',
      '.tsx',
      '.ts',
      '.jsx',
      '.js',
      '.json',
    ],
  },
  define: {
    __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
    global: 'window',
    ...envDefines,
  },
  optimizeDeps: {
    exclude: ['react-native-safe-area-context'],
  },
  server: {
    port: 3000,
    open: true,
  },
});
