import type { Locale } from '../config';
import { en, type Messages } from './en';
import { tr } from './tr';
import { de } from './de';
import { fr } from './fr';
import { it } from './it';
import { es } from './es';

export type { Messages };

export const dictionaries: Record<Locale, Messages> = {
    en,
    tr,
    de,
    fr,
    it,
    es,
};
