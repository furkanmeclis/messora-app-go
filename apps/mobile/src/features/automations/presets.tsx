import { AUTOMATION_RECIPES } from '@/features/market/api';
import { MarketShelf } from '@/features/market/market-screen';
import { useT } from '@/i18n/i18n';

/**
 * The ready automations: the Market's shelf of content packs (category
 * automation-recipes). A row opens the pack's Market page, where it is
 * installed as in the Market (privacy declaration, content language);
 * the automation it adds starts turned off.
 */
export function PresetList() {
    const t = useT();
    return (
        <MarketShelf
            testID="automation-presets"
            category={AUTOMATION_RECIPES}
            footer={t('automations.presets.body')}
            empty={t('automations.presets.empty')}
        />
    );
}
