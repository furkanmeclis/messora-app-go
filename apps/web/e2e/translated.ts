import type { Page } from '@playwright/test';

/**
 * Does to the page what a browser's page translation does: every text node
 * is taken out and a <font> with the translated text stands in its place.
 * React keeps its reference to the text node that is gone. "Skip" becomes
 * "[Skip]", so a test can tell translated text from text React wrote later.
 */
export async function translatePage(page: Page) {
    // React takes the page over first: it throws away what was changed before.
    await page.waitForFunction(() =>
        [...document.querySelectorAll('button')].every((b) =>
            Object.keys(b).some((k) => k.startsWith('__reactFiber$')),
        ),
    );
    await page.evaluate(() => {
        const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
            (n) =>
                n.nodeValue?.trim() &&
                !n.parentElement?.closest('script,style,textarea,font')
                    ? NodeFilter.FILTER_ACCEPT
                    : NodeFilter.FILTER_REJECT,
        );
        const texts: Text[] = [];
        while (walker.nextNode()) texts.push(walker.currentNode as Text);
        for (const text of texts) {
            const font = document.createElement('font');
            const inner = font.appendChild(document.createElement('font'));
            inner.textContent = `[${text.nodeValue}]`;
            text.replaceWith(font);
        }
    });
}
