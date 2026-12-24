/** The checks of the published prices (platform admin panel). */
const priceCheck = {
    title: 'Price check',
    aiAbout:
        'The providers’ price pages are read once a day. Prices never change on their own: you apply what is different.',
    metaAbout:
        'Meta’s price page is read once a day to see whether a new rate card is out. Meta offers no prices to read automatically, so you import the card as CSV.',
    check: 'Check now',
    checking: 'Checking…',
    lastCheck: 'Last check:',
    lastRead: 'Last read:',
    lastUpdate: 'Prices last updated:',
    notYet: 'not yet',
    source: 'Official page',
    off: 'The daily check is off on this server. Use “Check now”.',
    failed: 'The page could not be read',
    failedHint:
        'Prices stay as they are. Check the official page by hand; the check tries again every hour.',
    state: {
        never: 'Not checked yet',
        failed: 'Check failed',
        open: 'Different prices',
        ok: 'Up to date',
    },
    metaState: {
        never: 'Not checked yet',
        failed: 'Check failed',
        open: 'A card is missing',
        ok: 'Up to date',
    },
    differences: 'Differences: {count}',
    inForce: 'In force since',
    upcoming: 'Announced for',
    imported: 'Imported',
    missing: 'Not imported',
    metaTodo: 'Download the card from Meta’s page and import it below.',
    new: 'No price yet',
    heldBadge: 'Held for review',
    held: {
        big_change: 'A price more than doubled or halved.',
        zero: 'A price is zero.',
        output_below_input: 'Output is cheaper than input.',
        cache_above_input: 'Reading the cache costs more than input.',
        threshold_removed: 'The price for long requests is gone.',
        currency: 'The current price is not in US dollars.',
    },
    rates: {
        input: 'Input',
        output: 'Output',
        cached_input: 'Cache read',
        cache_write_5m: 'Cache write',
        cache_write_1h: 'Cache write (1 hour)',
    },
    over: 'Requests over {count} tokens:',
    apply: 'Apply',
    reviewApply: 'Review and apply',
    applyAll: 'Apply all ({count})',
    applyTitle: 'Apply the new price? ({count})',
    applyBody: 'It is valid from today. Costs already recorded do not change.',
    applyHeld:
        'This change is unusual. Compare it with the official page first. It is valid from today.',
    applied: 'Prices applied: {count}',
    showAll: 'Show all ({count})',
    showLess: 'Show less',
    unlisted: 'Not on the page, check by hand:',
    notChecked: 'US dollars per 1M tokens. DeepSeek prices are not checked.',
};

export default priceCheck;
