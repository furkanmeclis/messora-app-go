import type { Translate } from '@/i18n/translate';

import type { LimitProblem } from './limits';

/** The translated message of a WhatsApp limit problem. */
export function limitText(t: Translate, p: LimitProblem): string {
    switch (p.code) {
        case 'kind':
            return t('library.wrongKind');
        case 'gif':
            return t('library.limits.gif');
        case 'type':
            return t(`library.limits.type.${p.want}`);
        case 'size':
            return t('library.limits.size', { size: p.sizeMb, max: p.maxMb });
        case 'edge':
            return t('library.limits.edge', { max: p.max });
    }
}
