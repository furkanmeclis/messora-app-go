// Where the site's large media live: Messora's public bucket behind Amazon
// CloudFront (cdn.messora.tech, folder site/). Change MEDIA_BASE and the
// server's CSP origin together (server/server.mjs, MEDIA_ORIGIN).
import type { Lang } from './types';

export const MEDIA_BASE = 'https://cdn.messora.tech/site';

/** The film exists in Turkish and English; the other languages show the English one. */
export const promo = (page: Lang) => {
  const lang = page === 'tr' ? 'tr' : 'en';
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
