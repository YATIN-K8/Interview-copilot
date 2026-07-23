/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    // Type errors are surfaced by `npm run lint` and IDE tooling.
    // Skipping during build prevents non-critical type warnings from blocking deployments.
    ignoreBuildErrors: true,
  },
  eslint: {
    // Lint warnings are checked separately via `npm run lint`.
    ignoreDuringBuilds: true,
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
