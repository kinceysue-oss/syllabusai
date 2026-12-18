export default function manifest() {
  return {
    name: 'SyllabAI',
    short_name: 'SyllabAI',
    description: 'Your semester in seconds',
    start_url: '/',
    display: 'standalone',
    background_color: '#FFD23F',
    theme_color: '#FFD23F',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}