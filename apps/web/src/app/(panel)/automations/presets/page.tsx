import { redirect } from 'next/navigation';
import { AUTOMATION_RECIPES, marketShelfHref } from '@/lib/market';

/**
 * The former preset library: the ready automations are Market content
 * packs now, so old links open the Market's shelf.
 */
export default function PresetsPage(): never {
    redirect(marketShelfHref(AUTOMATION_RECIPES));
}
