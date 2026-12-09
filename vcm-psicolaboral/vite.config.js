import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['server.js', 'src/**/*.{js,jsx}'],
      exclude: [
        'src/main.jsx',
        'src/setupTest.js',
        'src/setupTests.js',
        'src/**/*.test.{js,jsx}',
        'src/data/**',
        'src/utils/googleCalendar.js',
      ],
      thresholds: {
        lines: 85,
        functions: 72,
        branches: 56,
        statements: 85,
      },
    },
  },
});