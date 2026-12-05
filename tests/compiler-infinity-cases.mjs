// SPDX-License-Identifier: BSD-3-Clause
// Transcripts recorded on the native x64 and Wasm interpreters. Their whole-
// digit accumulation first exceeds the real range at different digit counts.
export function infinityConsumerFixture(binary64) {
    const tooBig = '20:Number too big';
    const cases = [
        ['PRINT ;v;"/";STR$(v);"/";+v;"/";ABS(v);"/";INT(v)', 'INF/INF/INF/INF/INF'],
        ['PRINT ;SGN(v);"/";v>1;"/";v=v;"/";v<0', '1/-1/-1/0'],
        ['@%=&1010100:PRINT ;v;"/";STR$(v)', 'INF/INF'],
        ['@%=&20000:PRINT ;v;"/";STR$(v)', 'inf/INF'],
        ['@%=&1820908:PRINT ;v;"/";STR$(v)', 'inf/inf'],
        ['a(0)=v:PRINT ;a(0)', 'INF'],
        ['a#(0)=v', tooBig],
        ['i%(0)=v', tooBig],
        ['t#=v', tooBig],
        ['t&=v', tooBig],
        ['PRINT ;~v', tooBig],
        ['IF v THEN PRINT "true"', tooBig],
        ['PRINT ;v OR 1', tooBig],
        ['PRINT ;v DIV 1', tooBig],
        ['PRINT ;v+0', tooBig],
        ['PRINT ;v-v', tooBig],
        ['PRINT ;v*2', tooBig],
        ['PRINT ;v^2', tooBig],
        ['PRINT ;v*0;"/";0*v;"/";1/v;"/";v^0', '0/0/0/1'],
        ['PRINT ;v/2', '18:Division by zero'],
        ['PRINT ;v/v', '18:Division by zero'],
        ['PRINT ;ATN(v)', '1.57079633'],
        ['PRINT ;SQR(v)', '21:Negative root'],
        ['PRINT ;LN(v)', '22:Logarithm range'],
        ['PRINT ;EXP(v)', '24:Exponent range'],
        ['PRINT ;SIN(v)', tooBig],
        ['PRINT ;RAD(v)', tooBig],
        ['PRINT ;2^v', '22:Logarithm range'],
        ['PRINT ;0^v', '0'],
    ];
    if (binary64) {
        cases.push(
            ['PRINT ;-v;"/";ABS(-v);"/";INT(-v);"/";SGN(-v)', '-INF/INF/-INF/-1'],
            ['@%=&1020900:PRINT ;STR$(-v)', '-inf'],
            ['PRINT ;EXP(-v);"/";2^(-v)', '0/0'],
        );
    }
    const lines = [
        'DIM a(0),a#(0),i%(0)',
        `v=VAL(STRING$(${binary64 ? 309 : 4933},"9"))`,
        ...cases.map((_, index) => `PROCtest${index}`),
        'END',
    ];
    for (const [index, [statement]] of cases.entries()) {
        lines.push(`DEF PROCtest${index}`, '@%=&900',
            'ON ERROR LOCAL @%=&900:PRINT ;ERR;":";REPORT$:ENDPROC', statement, 'ENDPROC');
    }
    return {name: 'infinite numeric-text consumers', source: lines.join('\n') + '\n',
        output: cases.map(([, output]) => output + '\r\n').join('')};
}
