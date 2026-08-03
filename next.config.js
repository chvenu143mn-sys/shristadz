/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  images: {
    unoptimized: true,
  },
  // deploy-trigger: bunny-debug-%s\n};

module.exports = nextConfig;
