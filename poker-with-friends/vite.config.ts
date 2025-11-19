import { defineConfig } from 'vite';
import angular from '@angular-devkit/vite-plugin-angular';

export default defineConfig({
  plugins: [angular()],
  server: {
    host: '0.0.0.0',
    port: 4200,
    allowedHosts: ['all'],
  },
});
