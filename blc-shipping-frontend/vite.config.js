import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    // base: '/blc-shipping/',
    plugins: [react()],
    server: {
      host: true,
      port: env.VITE_SERVER_PORT,
      strictPort: true,
      proxy: {
        "/api": {
          target: env.VITE_SERVER_TARGET,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      host: true,
      port: env.VITE_SERVER_PORT,
      strictPort: true,
      allowedHosts: [
        "shipping-blc.petra.ac.id",
        "blc.petra.ac.id/*",
        "blc.petra.ac.id",
        "kelvinsidhartasie.my.id",
        "*.kelvinsidhartasie.my.id",
        "frontend.kelvinsidhartasie.my.id",
        "*.slg.petra.ac.id",
        "slg.petra.ac.id",
        "*.blc.works",
        "blc.works",
        "192.168.160.20"
      ],
    },
  };
});