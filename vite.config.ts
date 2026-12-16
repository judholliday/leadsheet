/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Other checkouts of this repo live in .claude/worktrees; don't run their tests too.
  test: { exclude: ['**/node_modules/**', '**/.claude/**'] },
})
