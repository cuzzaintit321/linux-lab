import type { NextConfig } from "next";
import {
  API_SECURITY_HEADERS,
  DOCUMENT_SECURITY_HEADERS,
} from "./lib/security-headers";

function toHeaderEntries(record: Record<string, string>) {
  return Object.entries(record).map(([key, value]) => ({ key, value }));
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: toHeaderEntries(API_SECURITY_HEADERS),
      },
      {
        source: "/:path*",
        headers: toHeaderEntries(DOCUMENT_SECURITY_HEADERS),
      },
    ];
  },
};

export default nextConfig;
