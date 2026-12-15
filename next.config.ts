import type { NextConfig } from "next"

// Cloudflare Pages serves the files in `out`. There is no Next server, so the
// security headers that used to live in headers() are in public/_headers.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
}

export default nextConfig
