import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "exceljs", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
