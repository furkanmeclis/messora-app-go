/**
 * A quick, local estimate of how guessable a new password is, for the meter
 * under "new password" fields. The API has the final say (length, common
 * password list); this only nudges people before they submit.
 */

export const PASSWORD_MIN = 12;

export type StrengthScore = 0 | 1 | 2 | 3 | 4;
export type StrengthLabel = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

export type Strength = {
    score: StrengthScore;
    label: StrengthLabel;
    /** Shorter than the API's minimum; the form will not submit. */
    tooShort: boolean;
    /**
     * Why the score is lower than the length suggests: it contains the
     * person's name, e-mail or company, or a very common word.
     */
    reason?: 'personal' | 'common';
};

const LABELS: StrengthLabel[] = ['empty', 'weak', 'fair', 'good', 'strong'];

/** Words that make a password easy to guess wherever they appear. */
const COMMON = [
    'password',
    'parola',
    'sifre',
    'qwerty',
    'asdf',
    'letmein',
    'welcome',
    'hosgeldin',
    'admin',
    'iloveyou',
    'monkey',
    'dragon',
    'master',
    'sunshine',
    'football',
    'galatasaray',
    'fenerbahce',
    'besiktas',
    'messora',
    'whatsapp',
    'abc123',
    '123456',
    '111111',
    '000000',
];

const SEQUENCES = [
    'abcdefghijklmnopqrstuvwxyz',
    '01234567890',
    'qwertyuiop',
    'asdfghjkl',
    'zxcvbnm',
];

function hasSequence(lower: string, run = 4): boolean {
    for (const seq of SEQUENCES) {
        for (const s of [seq, [...seq].reverse().join('')]) {
            for (let i = 0; i + run <= s.length; i++) {
                if (lower.includes(s.slice(i, i + run))) return true;
            }
        }
    }
    return false;
}

/** One lower-case letter without accents per character ("Ş" → "s"). */
function fold(text: string): string[] {
    return [...text].map((c) => {
        const l = c.toLocaleLowerCase('tr').normalize('NFD');
        return l === 'ı' ? 'i' : ([...l][0] ?? c);
    });
}

/** The characters of chars that belong to none of the words. */
function without(chars: string[], words: string[]): string[] {
    const low = fold(chars.join(''));
    const drop = new Set<number>();
    for (const word of words) {
        const w = fold(word);
        for (let i = 0; i + w.length <= low.length; i++) {
            if (w.every((c, j) => low[i + j] === c)) {
                for (let j = 0; j < w.length; j++) drop.add(i + j);
            }
        }
    }
    return chars.filter((_, i) => !drop.has(i));
}

/** Points for the length and variety of what is not a guessable word. */
function points(rest: string[], guessable: boolean): number {
    const text = rest.join('');
    const lower = fold(text).join('');
    const length = rest.length;
    let score = length >= 20 ? 3 : length >= 16 ? 2.5 : length >= 12 ? 2 : 1;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) =>
        r.test(text),
    ).length;
    score += classes >= 4 ? 1.5 : classes === 3 ? 1 : classes === 2 ? 0.5 : 0;
    const varied = new Set(lower).size > Math.max(3, length / 4);
    if (!varied) score -= 1.5;
    if (/(.)\1\1/.test(lower)) score -= 0.5;
    if (hasSequence(lower)) score -= 1;
    // Too little is left besides the guessable words.
    if (guessable && length < 10) return Math.min(score, 1);
    // An accepted, varied password is at least fair.
    if (length >= PASSWORD_MIN && classes >= 3 && varied) {
        return Math.max(score, 2);
    }
    return score;
}

/**
 * Scores a password from 1 (weak) to 4 (strong); 0 means empty. Common
 * words and personal ones (name, e-mail, company) add nothing: only the
 * rest of the password counts.
 */
export function passwordStrength(
    password: string,
    personal: readonly string[] = [],
): Strength {
    if (!password) return { score: 0, label: 'empty', tooShort: true };
    const chars = [...password];
    const tooShort = chars.length < PASSWORD_MIN;
    const words = personal
        .flatMap((p) => p.split(/[^\p{L}\p{N}]+/u))
        .filter((w) => w.length >= 3);
    const grade = (rest: string[]) => {
        const p = points(rest, rest.length < chars.length);
        const n = Math.max(1, Math.min(4, Math.floor(p)));
        return (tooShort ? 1 : n) as StrengthScore;
    };

    const full = grade(chars);
    const uncommon = without(chars, COMMON);
    const score = grade(without(uncommon, words));
    const reason =
        score >= full
            ? undefined
            : score < grade(uncommon)
              ? 'personal'
              : 'common';
    return {
        score,
        label: LABELS[score]!,
        tooShort,
        ...(reason ? { reason } : {}),
    };
}
