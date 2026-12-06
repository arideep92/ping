import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@ping/shared', '@ping/validation'],
  allowedDevOrigins: ['localhost', '127.0.0.1', '*.local', '192.168.*.*', '10.*.*.*', '172.16.*.*'],
};

export default nextConfig;
