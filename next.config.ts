import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // Other lockfiles further up the disk would otherwise be taken for the root.
  turbopack: { root: import.meta.dirname },
};

export default config;
