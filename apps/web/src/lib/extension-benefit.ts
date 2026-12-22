/**
 * The admin's form of an extension benefit (a code's or a referral
 * tier's, the API's ExtensionBenefit): the extension free or a percent /
 * dollar discount on its lines, for some months or for good.
 */

export type BenefitKind = 'free' | 'percent' | 'amount';

export const BENEFIT_KINDS: readonly BenefitKind[] = [
    'free',
    'percent',
    'amount',
];

export type ExtensionBenefit = {
    extension: string;
    benefit: BenefitKind;
    percent?: string | null;
    amount?: string | null;
    months?: number | null;
};

export type BenefitDraft = {
    extension: string;
    benefit: BenefitKind;
    percent: string;
    /** Dollars ("5", "5.50"). */
    amount: string;
    /** '' for good. */
    months: string;
};

export type BenefitErrors = Partial<
    Record<'extension' | 'percent' | 'amount' | 'months', string>
>;

export const EMPTY_BENEFIT: BenefitDraft = {
    extension: '',
    benefit: 'free',
    percent: '',
    amount: '',
    months: '',
};

const PERCENT = /^[0-9]{1,3}([.,][0-9]{1,2})?$/;
const DOLLARS = /^[0-9]{1,9}([.,][0-9]{1,2})?$/;

export function benefitDraftOf(b?: ExtensionBenefit | null): BenefitDraft {
    if (!b) return { ...EMPTY_BENEFIT };
    return {
        extension: b.extension,
        benefit: b.benefit,
        percent: b.percent ?? '',
        amount: b.amount ?? '',
        months: b.months != null ? String(b.months) : '',
    };
}

/**
 * The draft as an ExtensionBenefit with the values as typed (a form that
 * keeps the API shape while editing); benefitOf(benefitDraftOf(b)) before
 * sending.
 */
export function benefitRaw(d: BenefitDraft): ExtensionBenefit {
    return {
        extension: d.extension,
        benefit: d.benefit,
        months: d.months.trim() ? Number(d.months.trim()) : null,
        ...(d.benefit === 'percent' ? { percent: d.percent } : {}),
        ...(d.benefit === 'amount' ? { amount: d.amount } : {}),
    };
}

export function validateBenefit(d: BenefitDraft): BenefitErrors {
    const e: BenefitErrors = {};
    if (!d.extension) e.extension = 'required';
    if (d.benefit === 'percent') {
        const p = d.percent.trim();
        const n = Number(p.replace(',', '.'));
        if (!PERCENT.test(p) || n <= 0 || n > 100) e.percent = 'invalid';
    }
    if (d.benefit === 'amount') {
        const a = d.amount.trim();
        if (!DOLLARS.test(a) || Number(a.replace(',', '.')) <= 0) {
            e.amount = 'invalid';
        }
    }
    const m = d.months.trim();
    if (m && (!/^[0-9]+$/.test(m) || Number(m) < 1 || Number(m) > 120)) {
        e.months = 'invalid';
    }
    return e;
}

/** The API's ExtensionBenefit of a valid draft. */
export function benefitOf(d: BenefitDraft): ExtensionBenefit {
    const months = d.months.trim() ? Number(d.months) : null;
    const out: ExtensionBenefit = {
        extension: d.extension,
        benefit: d.benefit,
        months,
    };
    if (d.benefit === 'percent') {
        out.percent = d.percent.trim().replace(',', '.');
    }
    if (d.benefit === 'amount') {
        out.amount = Number(d.amount.trim().replace(',', '.')).toFixed(2);
    }
    return out;
}
