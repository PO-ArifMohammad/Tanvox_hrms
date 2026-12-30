import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Tells the browser to run only this site's own code and to refuse being shown inside another site.
 * Applied by `vite preview`; a web server hosting dist/ must send the same headers (see SECURITY.md).
 */
const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  // Browsers remember to use https only. Ignored over plain http, so local preview is unaffected.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
}

// In development the API is proxied so the refresh-token cookie stays same-origin.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:4000', changeOrigin: true, xfwd: true },
    },
  },
  // SHARE_HOST lets a temporary sharing link (e.g. .trycloudflare.com) reach `vite preview`.
  preview: { headers: securityHeaders, allowedHosts: process.env.SHARE_HOST ? [process.env.SHARE_HOST] : [] },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'charts', test: /node_modules[\\/](recharts|d3-[a-z]+|victory-vendor)[\\/]/ },
          ],
        },
      },
    },
  },
})
