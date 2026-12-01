import type { ColorScheme, Palette } from '@/design/tokens';

/**
 * The chat's own colours: Messora's indigo for our bubbles (WhatsApp's
 * green is deliberately not used), white or graphite for the customer's,
 * a soft paper for internal notes and a blue for read ticks. Text on every
 * bubble keeps at least 4.5:1 contrast (unit tested).
 */
export type ChatPalette = {
    wallpaper: string;
    pattern: string;
    outBubble: string;
    inBubble: string;
    onBubble: string;
    meta: string;
    quoteBar: string;
    quoteBg: string;
    noteBg: string;
    noteBorder: string;
    pill: string;
    onPill: string;
    read: string;
    link: string;
};

export function chatPalette(scheme: ColorScheme, colors: Palette): ChatPalette {
    return scheme === 'dark'
        ? {
              wallpaper: '#0C0D12',
              pattern: 'rgba(255,255,255,0.045)',
              outBubble: '#2A2E66',
              inBubble: '#1D1E25',
              onBubble: '#F3F3F6',
              meta: '#AEB1C2',
              quoteBar: colors.primary,
              quoteBg: 'rgba(255,255,255,0.07)',
              noteBg: '#352E17',
              noteBorder: '#8A6D1C',
              pill: '#1D1E25',
              onPill: '#C9CBD6',
              read: '#5DB8FF',
              link: '#9FB0FF',
          }
        : {
              wallpaper: '#ECEEF5',
              pattern: 'rgba(59,76,202,0.06)',
              outBubble: '#DCE2FF',
              inBubble: '#FFFFFF',
              onBubble: '#121319',
              meta: '#565967',
              quoteBar: colors.primary,
              quoteBg: 'rgba(11,18,32,0.05)',
              noteBg: '#FFF3CF',
              noteBorder: '#E0B341',
              pill: '#FFFFFF',
              onPill: '#4A4D5A',
              read: '#0A6FD6',
              link: '#2E2B8B',
          };
}
