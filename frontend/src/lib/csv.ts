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
