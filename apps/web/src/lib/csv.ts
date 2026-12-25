/**
 * CSV for the admin panel's exports: RFC 4180 quoting, a BOM so Excel
 * reads UTF-8 (Turkish letters), and cells that would start a formula in a
 * spreadsheet prefixed with an apostrophe (CSV injection).
 */
export type CsvValue = string | number | boolean | null | undefined;

export function csvCell(v: CsvValue): string {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: CsvValue[][]): string {
    return (
        '﻿' +
        [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') +
        '\r\n'
    );
}

/**
 * The rows of a CSV text (quoted cells may hold delimiters and line breaks).
 * The delimiter is the first one the header line has; an unfinished last
 * row is left out, so the start of a long file can be read.
 */
export function parseCsv(text: string): string[][] {
    const src = text.replace(/^\uFEFF/, '');
    const comma = /[;,\t|]/.exec(src)?.[0] ?? ',';
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < src.length; i++) {
        const c = src[i]!;
        if (quoted) {
            if (c !== '"') cell += c;
            else if (src[i + 1] === '"') {
                cell += c;
                i++;
            } else quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === comma) {
            row.push(cell);
            cell = '';
        } else if (c === '\n') {
            rows.push([...row, cell.replace(/\r$/, '')]);
            row = [];
            cell = '';
        } else cell += c;
    }
    return rows;
}

/** A file name like "companies-2026-11-29.csv". */
export function csvName(base: string, now = new Date()): string {
    return `${base}-${now.toISOString().slice(0, 10)}.csv`;
}

/** Saves text as a file in the browser. */
export function download(name: string, text: string, type = 'text/csv') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
