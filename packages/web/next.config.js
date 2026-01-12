/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,

    // Enable experimental features for SST
    experimental: {
        serverActions: {
            bodySizeLimit: '50mb',
        },
    },

    // Configure for large file uploads
    api: {
        bodyParser: {
            sizeLimit: '50mb',
        },
    },
};

module.exports = nextConfig;
