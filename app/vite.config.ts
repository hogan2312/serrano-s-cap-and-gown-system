import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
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
              // Excel parsing is only needed when users import/export spreadsheets.
              name: "xlsx-vendor",
              test: /node_modules[\\/]xlsx[\\/]/,
            },
            {
              // OCR is only needed for image-based student roster imports.
              name: "tesseract-vendor",
              test: /node_modules[\\/]tesseract\\.js[\\/]/,
            },
            {
              name: "tesseract-core-vendor",
              test: /node_modules[\\/]tesseract\\.js-core[\\/]/,
            },
            {
              // Keep this fallback last so named groups take precedence.
              name: "vendor",
              test: /node_modules[\\/]/,
            },
          ],
        },
      },
    },
  },
});
