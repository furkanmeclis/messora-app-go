/**
 * Sector guide content. The Turkish and English texts started as a copy of
 * the website's solution pages (apps/website/src/data/solutions.{tr,en}.ts),
 * so the panel never fetches the site; German, French, Italian and Spanish
 * are written here. One file per language in ./sector-content/.
 *
 * Rules for a template body (sector-content.test.ts checks them): no
 * variable at the start or end and no two side by side (Meta rejects
 * those), the same variables in every language, and STOP as the opt-out
 * word (the one word that is a default stop word in every workspace).
 * Authentication templates are left out (Meta fixes their text).
 */
import type { Locale } from '../i18n/config.ts';
import de from './sector-content/de.ts';
import en from './sector-content/en.ts';
import es from './sector-content/es.ts';
import fr from './sector-content/fr.ts';
import it from './sector-content/it.ts';
import tr from './sector-content/tr.ts';

/** The sectors with content: the solution page (English slug) and templates. */
export const SECTORS = {
    ecommerce: {
        slug: 'ecommerce',
        templates: {
            shipping_update: 'UTILITY',
            order_confirmation: 'UTILITY',
            cart_reminder: 'MARKETING',
        },
    },
    retail: {
        slug: 'retail',
        templates: { item_ready: 'UTILITY', seasonal_sale: 'MARKETING' },
    },
    health: {
        slug: 'healthcare-and-clinics',
        templates: {
            appointment_reminder: 'UTILITY',
            appointment_booked: 'UTILITY',
        },
    },
    education: {
        slug: 'education',
        templates: { class_reminder: 'UTILITY', enrolment_open: 'MARKETING' },
    },
    travel: {
        slug: 'travel-and-hotels',
        templates: {
            booking_confirmation: 'UTILITY',
            arrival_details: 'UTILITY',
            stay_feedback: 'MARKETING',
        },
    },
    realestate: {
        slug: 'real-estate',
        templates: {
            viewing_appointment: 'UTILITY',
            new_listings: 'MARKETING',
        },
    },
    services: {
        slug: 'service-businesses',
        templates: { appointment_reminder: 'UTILITY', job_done: 'UTILITY' },
    },
} as const;

export type GuideCategory = 'MARKETING' | 'UTILITY';
export type TemplateText = {
    /** The template name sent to Meta (a-z, 0-9, _). */
    name: string;
    /** What people read instead of the name. */
    title: string;
    body: string;
    /** Quick replies. */
    buttons: string[];
    /** One fitting sample value per variable, in order. */
    samples: string[];
};
export type SectorTexts = {
    [S in keyof typeof SECTORS]: {
        summary: string;
        templates: Record<keyof (typeof SECTORS)[S]['templates'], TemplateText>;
        tips: { title: string; body: string }[];
    };
};

export const SECTOR_TEXTS: Record<Locale, SectorTexts> = {
    en,
    tr,
    de,
    fr,
    it,
    es,
};
