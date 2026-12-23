/**
 * The first draft of a status page incident, written from the choices of
 * its form, so opening one takes the affected services and one click. The
 * status page is in Turkish and English whatever the admin's language, so
 * the texts live here and not in the message files. Unit-tested.
 */
import type { Schemas } from './types.ts';

type Kind = Schemas['StatusIncidentKind'];
type Status = Schemas['StatusIncidentStatus'];
type Impact = Schemas['StatusIncidentImpact'];
type ComponentKey = Schemas['StatusComponentKey'];
export type Bilingual = { tr: string; en: string };

/** The services of the status page, in its order. */
export const STATUS_COMPONENTS: ComponentKey[] = [
    'app',
    'api',
    'webhooks',
    'realtime',
    'email',
    'website',
];

const NAMES: Record<ComponentKey, Bilingual> = {
    app: { tr: 'Panel', en: 'Panel' },
    api: { tr: 'API', en: 'API' },
    webhooks: { tr: 'Webhook’lar', en: 'Webhooks' },
    realtime: { tr: 'Anlık güncellemeler', en: 'Realtime' },
    email: { tr: 'E-posta', en: 'E-mail' },
    website: { tr: 'Web sitesi', en: 'Website' },
};

const IMPACTS: Record<Impact, Bilingual> = {
    degraded: { tr: 'yavaşlık', en: 'slow performance' },
    partial_outage: { tr: 'kısmi kesinti', en: 'partial outage' },
    major_outage: { tr: 'büyük kesinti', en: 'major outage' },
    maintenance: { tr: 'bakım', en: 'maintenance' },
};

const UPDATES: Record<Status, Bilingual> = {
    investigating: {
        tr: 'Nedenini araştırıyoruz; gelişmeleri burada paylaşacağız.',
        en: 'We are looking into the cause and will post updates here.',
    },
    identified: {
        tr: 'Nedenini bulduk, düzeltiyoruz.',
        en: 'We found the cause and are working on a fix.',
    },
    monitoring: {
        tr: 'Düzeltme uygulandı; sonucu izliyoruz.',
        en: 'A fix is in place and we are monitoring the result.',
    },
    resolved: {
        tr: 'Sorun giderildi.',
        en: 'The problem is resolved.',
    },
    scheduled: {
        tr: 'Bakım planlanan saatte yapılacak; bu sırada kısa kesintiler olabilir.',
        en: 'The maintenance will run at the planned time; short interruptions are possible.',
    },
    in_progress: {
        tr: 'Bakım başladı; bu sırada kısa kesintiler olabilir.',
        en: 'The maintenance has started; short interruptions are possible.',
    },
    completed: {
        tr: 'Bakım tamamlandı.',
        en: 'The maintenance is complete.',
    },
};

/** The text of a status change. */
export function suggestUpdate(status: Status): Bilingual {
    return UPDATES[status];
}

/** The title and the first message; empty until a service is chosen. */
export function suggestIncident({
    kind,
    status,
    impact,
    components,
}: {
    kind: Kind;
    status: Status;
    impact: Impact;
    components: readonly ComponentKey[];
}): { title: Bilingual; message: Bilingual } {
    // The page's order, not the order of the clicks.
    const chosen = STATUS_COMPONENTS.filter((c) => components.includes(c));
    if (chosen.length === 0)
        return { title: { tr: '', en: '' }, message: { tr: '', en: '' } };
    const names = (l: keyof Bilingual) =>
        chosen.map((c) => NAMES[c][l]).join(', ');
    const update = UPDATES[status];
    return {
        title:
            kind === 'maintenance'
                ? {
                      tr: `Planlı bakım: ${names('tr')}`,
                      en: `Scheduled maintenance: ${names('en')}`,
                  }
                : {
                      tr: `${names('tr')}: ${IMPACTS[impact].tr}`,
                      en: `${names('en')}: ${IMPACTS[impact].en}`,
                  },
        message: {
            tr: `Etkilenen hizmetler: ${names('tr')}. ${update.tr}`,
            en: `Affected services: ${names('en')}. ${update.en}`,
        },
    };
}
