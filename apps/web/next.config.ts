import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@ping/shared', '@ping/validation'],
};

export default nextConfig;
