import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./supabase-ca.crt"],
  },
};

export default nextConfig;
