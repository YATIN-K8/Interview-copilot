/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.INTERVIEW_BUILD_DIR || ".next",
  onDemandEntries: {
    maxInactiveAge: 5 * 60 * 1000,
    pagesBufferLength: 5,
  },
  async redirects() {
    return [{ source: "/docs/getting-started/what-is-aural", destination: "/docs/getting-started/what-is-antifirm", permanent: true }];
  },
  experimental: {
    serverComponentsExternalPackages: [
      "pdf-parse",
      "ws",
      "bufferutil",
      "utf-8-validate",
    ],
  },
};

export default nextConfig;
