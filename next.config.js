try {
  require('./scripts/patch-node-dns.cjs')
} catch {
  /* optional: DNS fallback for Tailscale MagicDNS */
}

const nextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**.supabase.co' }],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '12mb',
    },
    instrumentationHook: true,
  },
  // Work around a Windows-only Next.js bug where fs.readlink() on a regular file
  // throws EISDIR instead of EINVAL/ENOENT, crashing the build's trace plugin.
  // Disabling output file tracing skips that plugin. The Linux builder (Vercel)
  // keeps tracing on. Remove this once Next.js fixes the readlink error handling.
  ...(process.platform === 'win32' ? { outputFileTracing: false } : {}),
  // Windows dev: webpack pack cache can corrupt routes (intermittent 404 on HMR).
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = false
    }
    return config
  },
}
module.exports = nextConfig
