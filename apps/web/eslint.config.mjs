import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/**
 * Messora draws its own controls; the browser's native widgets look
 * different on every platform. Use the components in src/components/ui.
 */
const nativeControls = [
    {
        selector: "JSXOpeningElement[name.name='select']",
        message: 'Use <Select> or <Combobox> from components/ui.',
    },
    {
        selector:
            "JSXOpeningElement[name.name=/^(input|Input|TextField)$/] > JSXAttribute[name.name='type'][value.value=/^(date|time|datetime-local|month|week|color|checkbox|radio|range|number|file)$/]",
        message:
            'Use DatePicker, DateTimePicker, ColorPicker, Checkbox, RadioCards, Segmented, Slider, NumberField or FileDrop from components/ui.',
    },
    {
        selector:
            "CallExpression[callee.name=/^(confirm|alert|prompt)$/], CallExpression[callee.object.name='window'][callee.property.name=/^(confirm|alert|prompt)$/]",
        message: 'Use useConfirm() or a toast instead of browser dialogs.',
    },
];

/**
 * Text people read comes from src/i18n/messages in both languages. Single
 * words are left alone (brand names, codes, units).
 */
const hardCodedText = [
    {
        selector:
            ':not(JSXElement[openingElement.name.name=/^(code|pre|kbd)$/]) > JSXText[value=/\\p{L}{2,}\\s+\\p{L}{2,}/u]',
        message: 'Use t() with a message of src/i18n/messages.',
    },
    {
        selector:
            'JSXAttribute[name.name=/^(title|placeholder|alt|aria-label|aria-description|label|description)$/] > Literal[value=/\\p{L}{2,}\\s+\\p{L}{2,}/u]',
        message: 'Use t() with a message of src/i18n/messages.',
    },
    {
        selector:
            'JSXAttribute[name.name=/^(title|alt|aria-label)$/] > Literal[value=/^(?!Messora$)[A-Z][a-z]+$/]',
        message: 'Use t() with a message of src/i18n/messages.',
    },
];

const config = [
    ...nextVitals,
    ...nextTs,
    {
        files: ['src/**/*.{ts,tsx}'],
        rules: {
            'no-restricted-syntax': [
                'error',
                ...nativeControls,
                ...hardCodedText,
            ],
        },
    },
    { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts'] },
];

export default config;
