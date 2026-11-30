// Where the site's large media live. Videos come from a CDN (Bunny for now,
// CloudFront later): change MEDIA_BASE and the server's CSP origin together
// (server/server.mjs, MEDIA_ORIGIN).
export const MEDIA_BASE = 'https://messora-media.b-cdn.net';

export const promo = (lang: 'tr' | 'en') => {
  const f = (name: string) => `${MEDIA_BASE}/${name}`;
  return {
    loopPoster: f(`loop-${lang}-poster.webp`),
    filmPoster: f(`film-${lang}-poster.webp`),
    loop: {
      webm: { 1080: f(`loop-${lang}-1080.webm`), 720: f(`loop-${lang}-720.webm`) },
      mp4: { 1080: f(`loop-${lang}-1080.mp4`), 720: f(`loop-${lang}-720.mp4`) },
    },
    film: { webm: f(`film-${lang}-1080.webm`), mp4: f(`film-${lang}-1080.mp4`), mp4Small: f(`film-${lang}-720.mp4`) },
  };
};
