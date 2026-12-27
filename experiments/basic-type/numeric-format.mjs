// SPDX-License-Identifier: BSD-3-Clause
export function numberText(value, format = 0x90a) {
    const mode = format >>> 16 & 255, precision = format >>> 8 & 255;
    if (mode === 2 && precision <= 16) return value.toFixed(precision);
    if (mode !== 0 || precision > 16) return;
    if (value === 0) return '0';
    const digits = precision || 9;
    const [mantissa, exponent] = value.toExponential(digits - 1).split('e');
    if (+exponent < -4 || +exponent >= digits)
        return Number(mantissa) + 'E' + Number(exponent);
    return String(Number(value.toPrecision(digits)));
}
