import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// Format as month DD, HH:MM
const buildStamp = new Date()
  .toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
  .toLowerCase();
const listOfFoodAdjectives = [
  "sweet",
  "savory",
  "crispy",
  "chewy",
  "smooth",
  "icy",
  "warm",
  "cold",
  "hot",
  "cool",
  "sweet",
  "savory",
  "crispy",
  "chewy",
  "smooth",
  "icy",
  "warm",
  "cold",
  "hot",
  "cool",
];
const listOfFlavors = [
  "vanilla",
  "chocolate",
  "strawberry",
  "mint",
  "lemon",
  "ube",
  "matcha",
  "pineapple",
  "mango",
  "coconut",
];
const listOfDrinks = [
  "boba",
  "espresso",
  "tea",
  "soda",
  "juice",
  "cappuccino",
  "latte",
  "machiatto",
  "smoothie",
  "milkshake",
];
const randomPhrase = `${listOfFoodAdjectives[Math.floor(Math.random() * listOfFoodAdjectives.length)]} ${listOfFlavors[Math.floor(Math.random() * listOfFlavors.length)]} ${listOfDrinks[Math.floor(Math.random() * listOfDrinks.length)]}`;

export default defineConfig(({ mode }) => {
  const native = mode === "native";
  const host = process.env.TAURI_DEV_HOST;
  return {
    define: {
      "import.meta.env.VITE_APP_BUILD_TIMESTAMP": JSON.stringify(buildStamp),
      "import.meta.env.VITE_APP_RANDOM_PHRASE": JSON.stringify(randomPhrase),
    },
    plugins: [
      react(),
      !native &&
        VitePWA({
          registerType: "autoUpdate",
          includeAssets: [
            "favicon.ico",
            "favicon-32x32.png",
            "apple-touch-icon.png",
            "icon-192x192.png",
            "icon-512x512.png",
          ],
          manifest: {
            name: "Upwards",
            short_name: "Upwards",
            description:
              "Plan your day, track habits and focused time, and reflect — all locally first.",
            categories: ["productivity", "lifestyle"],
            theme_color: "#f4efe6",
            background_color: "#f4efe6",
            // Keep Android's status and navigation bars visible while still
            // launching outside of the browser's URL bar.
            display: "standalone",
            start_url: "/",
            icons: [
              {
                src: "icon-192x192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "icon-512x512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any",
              },
            ],
          },
          workbox: {
            globPatterns: ["**/*.{js,css,html,ico,png,jpg,jpeg,svg,woff2}"],
            runtimeCaching: [],
          },
        }),
    ],
    build: { outDir: native ? "dist-native" : "dist" },
    ...(native
      ? {
          clearScreen: false,
          server: {
            port: 1420,
            strictPort: true,
            host: host || "localhost",
            hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
            watch: { ignored: ["**/src-tauri/**"] },
          },
        }
      : {}),
    resolve: {
      alias: { "@": path.resolve(__dirname, "./src") },
    },
    test: {
      environment: "node",
    },
  };
});
