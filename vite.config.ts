import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig(({ command, mode }) => {
  const isTest = mode === 'test' || process.env.VITEST === 'true';
  return {
    root: command === 'serve' && !isTest ? 'src/client' : undefined,
    plugins: [
      react(),
      ...(command === 'build' && !isTest ? [devvit()] : []),
    ],
    server: {
      open: '/game.html',
    },
  };
});
