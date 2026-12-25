import type { NextConfig } from "next";

// Next.js dev mode needs eval() for its debugger/error overlay. Keep it out of production.
const scriptSrc = process.env.NODE_ENV === 'development'
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
  : "script-src 'self' 'unsafe-inline'";

const nextConfig: NextConfig = {
  // Keep the development indicator away from the sidebar account area.
  devIndicators: {
    position: 'bottom-right',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'eogtrhxzulronvldofon.supabase.co',
        port: '',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              scriptSrc,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' https://eogtrhxzulronvldofon.supabase.co data: blob:",
              "connect-src 'self' https://eogtrhxzulronvldofon.supabase.co https://*.supabase.co wss://eogtrhxzulronvldofon.supabase.co",
              // 文件预览：PDF 用 iframe，音视频用 media 元素，文件本体存在 Supabase Storage。
              "frame-src 'self' https://eogtrhxzulronvldofon.supabase.co blob:",
              "media-src 'self' https://eogtrhxzulronvldofon.supabase.co blob:",
              "frame-ancestors 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
