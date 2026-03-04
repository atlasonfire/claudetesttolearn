import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Prevent MIME-type sniffing
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Block the page from being loaded in a frame (clickjacking)
          { key: "X-Frame-Options", value: "DENY" },
          // Reflective XSS filter (legacy browsers)
          { key: "X-XSS-Protection", value: "1; mode=block" },
          // Only send origin on cross-origin navigations, no full URL
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Disable camera/microphone/geolocation access
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Force HTTPS for 2 years; apply to subdomains
          // Only enforced by browsers in production (ignored over HTTP)
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // Content Security Policy
          // unsafe-inline and unsafe-eval are required for Next.js App Router hydration.
          // For a stricter policy, implement nonce-based CSP in proxy.ts middleware.
          // Key protections: blocks object/embed, base-uri injection, cross-origin form
          // submissions, and restricts all resource fetches to same-origin.
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
