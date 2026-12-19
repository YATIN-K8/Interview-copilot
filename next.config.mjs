/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/training/coding/editor/**": ["./node_modules/monaco-editor/min/vs/**/*"],
  },
  devIndicators: false,
  distDir: process.env.INTERVIEW_BUILD_DIR || ".next",
  onDemandEntries: {
    maxInactiveAge: 5 * 60 * 1000,
    pagesBufferLength: 5,
  },
  async redirects() {
    return [{ source: "/docs/getting-started/what-is-aural", destination: "/docs/getting-started/what-is-antifirm", permanent: true }];
  },
  serverExternalPackages: [
      "pdf-parse",
      "ws",
      "bufferutil",
      "utf-8-validate",
  ],
};

export default nextConfig;
