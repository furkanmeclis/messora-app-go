import { Bot, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * AI clients Messora recognises (apps/backend/internal/modules/mcp Brands): their
 * name and logo (public/mcp-clients/<key>.svg, white on the brand's
 * colour). Unknown clients get a generic icon.
 */
export const MCP_BRANDS: Record<string, { name: string; color: string }> = {
    claude: { name: 'Claude', color: '#D97757' },
    chatgpt: { name: 'ChatGPT', color: '#0D0D0D' },
    cursor: { name: 'Cursor', color: '#18181B' },
    vscode: { name: 'Visual Studio Code', color: '#007ACC' },
    windsurf: { name: 'Windsurf', color: '#0B100F' },
    gemini: { name: 'Gemini', color: '#4C6EF5' },
    lechat: { name: 'Le Chat', color: '#FA520F' },
    perplexity: { name: 'Perplexity', color: '#1F7A80' },
    zed: { name: 'Zed', color: '#084CCF' },
    n8n: { name: 'n8n', color: '#EA4B71' },
};

/** The display name of a client: its brand's, else its own. */
export function mcpClientName(
    brand: string | null | undefined,
    name: string,
): string {
    return (brand && MCP_BRANDS[brand]?.name) || name;
}

export function McpClientLogo({
    brand,
    size = 'md',
    warn = false,
    className,
}: {
    brand?: string | null;
    size?: 'sm' | 'md' | 'lg';
    /** An unverified client: a warning icon instead of the generic one. */
    warn?: boolean;
    className?: string;
}) {
    const box = {
        sm: 'size-7 rounded-md',
        md: 'size-10 rounded-lg',
        lg: 'size-16 rounded-2xl',
    }[size];
    const glyph = { sm: 'size-4', md: 'size-6', lg: 'size-9' }[size];
    const b = brand ? MCP_BRANDS[brand] : undefined;
    if (!b) {
        const Icon = warn ? ShieldAlert : Bot;
        return (
            <span
                aria-hidden
                data-testid="mcp-logo-generic"
                className={cn(
                    'flex shrink-0 items-center justify-center border',
                    warn
                        ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
                        : 'bg-muted text-muted-foreground',
                    box,
                    className,
                )}
            >
                <Icon className={glyph} />
            </span>
        );
    }
    return (
        <span
            aria-hidden
            data-testid={`mcp-logo-${brand}`}
            className={cn(
                'flex shrink-0 items-center justify-center shadow-sm',
                box,
                className,
            )}
            style={{ backgroundColor: b.color }}
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG */}
            <img src={`/mcp-clients/${brand}.svg`} alt="" className={glyph} />
        </span>
    );
}
