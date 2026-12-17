/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { serviceWorker } from './pwa/plugin'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // The built site is served from judholliday.github.io/leadsheet/.
  base: command === 'build' || isPreview ? '/leadsheet/' : '/',
  plugins: [react(), tailwindcss(), serviceWorker()],
  // Other checkouts of this repo live in .claude/worktrees; don't run their tests too.
  test: { exclude: ['**/node_modules/**', '**/.claude/**'], setupFiles: ['src/test/setup.ts'] },
}))
