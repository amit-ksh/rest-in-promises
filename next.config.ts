import type { NextConfig } from 'next';

const config: NextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  // The share cards read these fonts from disk at run time.
  outputFileTracingIncludes: { '/card/**': ['./assets/*.ttf'] },
};
export default config;
