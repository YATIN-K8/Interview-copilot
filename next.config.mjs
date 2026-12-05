/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.INTERVIEW_BUILD_DIR || ".next",
  onDemandEntries: {
    maxInactiveAge: 5 * 60 * 1000,
    pagesBufferLength: 5,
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
