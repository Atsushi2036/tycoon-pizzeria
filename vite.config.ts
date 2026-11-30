import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Rutas relativas para GitHub Pages
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) {
            return 'phaser';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    // Configuración de Vitest
    include: ['src/tests/**/*.test.ts'],
    globals: true,
  },
});
