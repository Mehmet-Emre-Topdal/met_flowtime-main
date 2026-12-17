import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    reactCompiler: true,
    reactStrictMode: true,
    async rewrites() {
        return [
            { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/protected-resource" },
            { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/authorization-server" },
        ];
    },
    async headers() {
        return [
            {
                source: "/(.*)",
                headers: [
                    {
                        key: "Cross-Origin-Opener-Policy",
                        value: "same-origin-allow-popups",
                    },
                ],
            },
        ];
    },
};

export default nextConfig;
