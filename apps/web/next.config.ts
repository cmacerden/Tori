import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@tori/contracts"],
  async rewrites() {
    // Serve the existing welcome HTML/CSS/JS unchanged in layout, separate from app styles.
    return { beforeFiles: [{ source: "/", destination: "/welcome/index.html" }] };
  },
};
export default config;