/** @type {import('next').NextConfig} */
const dnoExcludedHosts = [
  { type: 'host', value: 'board.draftnightout.com' },
  { type: 'host', value: 'www.board.draftnightout.com' },
  { type: 'host', value: 'draftnightout.com' },
  { type: 'host', value: 'www.draftnightout.com' },
];

const nextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'admin.fsan.com' },
      { protocol: 'https', hostname: 'a.espncdn.com' },
      { protocol: 'https', hostname: 's.yimg.com' },
      { protocol: 'https', hostname: 'placehold.co' },
      { protocol: 'https', hostname: 'sleepercdn.com' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
    ],
  },
  async redirects() {
    return [
      {
        source: '/login',
        destination: 'https://admin.fsan.com/login',
        permanent: true,
        missing: dnoExcludedHosts,
      },
      {
        source: '/:sport(football|basketball|baseball|all)',
        destination: '/:sport/home',
        permanent: false,
        missing: dnoExcludedHosts,
      },
      // Excludes DNO domains completely via `missing` + protects dno-draft & tv on localhost
      {
        source: '/:slug((?!api|football|basketball|baseball|all|subscribe|scores|reset-password|player|admin|account|rankings|login|home|articles|videos|podcasts|search|teams|dno|dno-draft|tv|dashboard|agreement|feed|boom-bust|stream-dashboard|stream-remote)[a-zA-Z0-9-]+)',
        destination: '/football/articles/:slug',
        permanent: true,
        missing: dnoExcludedHosts,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/:view(home|articles|videos|podcasts|rankings|search)',
        destination: '/all/:view',
        missing: dnoExcludedHosts,
      },
      {
        source: '/:view(articles|videos|podcasts|search)/:slug',
        destination: '/all/:view/:slug',
        missing: dnoExcludedHosts,
      },
    ];
  },
};

export default nextConfig;