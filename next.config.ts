import type { NextConfig } from "next";

/** Only for the online sample (scripts/online): the parts of packages that the build cannot see by itself, and no search engines. */
const online: NextConfig = process.env.NETLIFY
  ? {
      outputFileTracingIncludes: { "/**": ["./node_modules/.prisma/client/*.node", "./node_modules/.prisma/client/schema.prisma", "./node_modules/@img/**/*", "./node_modules/pdf-parse/lib/**/*"] },
      headers: async () => [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }],
    }
  : {};

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "exceljs", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "60mb" } },
  poweredByHeader: false,
  devIndicators: false,
  ...online,
};

export default nextConfig;
