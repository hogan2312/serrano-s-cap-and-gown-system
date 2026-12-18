import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.png"],
      manifest: {
        name: "Serrano's Cap & Gown Management",
        short_name: "SCAG",
        description: "Serrano's Cap & Gown Management System",
        theme_color: "#281542",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: "supabase-vendor",
              test: /node_modules[\\/](@supabase|@supabase-js)[\\/]/,
            },
            {
              name: "query-vendor",
              test: /node_modules[\\/]@tanstack[\\/]react-query[\\/]/,
            },
            {
              name: "router-vendor",
              test: /node_modules[\\/]react-router(?:-dom)?[\\/]/,
            },
            {
              name: "xlsx-vendor",
              test: /node_modules[\\/]xlsx[\\/]/,
            },
            {
              name: "tesseract-vendor",
              test: /node_modules[\\/]tesseract\.js[\\/]/,
            },
            {
              name: "tesseract-core-vendor",
              test: /node_modules[\\/]tesseract\.js-core[\\/]/,
            },
            {
              name: "vendor",
              test: /node_modules[\\/]/,
            },
          ],
        },
      },
    },
  },
});