import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function devManifestPlugin() {
  return {
    name: 'business-doctte-dev-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.end(
          JSON.stringify({
            name: 'Business Doctte',
            short_name: 'Business',
            description: 'Suite de Gestão Corporativa Multi-Clínica',
            lang: 'pt-BR',
            start_url: '/',
            scope: '/',
            display: 'standalone',
            background_color: '#f8fafc',
            theme_color: '#0071e3',
            icons: [],
          })
        );
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), devManifestPlugin()],
  server: {
    port: 5174,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          charts: ['recharts'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
