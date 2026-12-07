import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file: scripts, styles and fonts inline, nothing loaded from the internet.
export default defineConfig({
  plugins: [svelte(), viteSingleFile()],
  build: { outDir: 'build', assetsInlineLimit: 100_000_000, cssCodeSplit: false },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' }
});
