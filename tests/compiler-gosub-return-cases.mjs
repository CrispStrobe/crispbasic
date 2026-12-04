// SPDX-License-Identifier: BSD-3-Clause
// A result/ENDPROC leaves the wrong frame if a GOSUB in this invocation is pending.
const source = (...lines) => lines.join('\n') + '\n';

export const gosubReturnCases = [
    ...[
        ['direct', 'GOSUB 200', 1],
        ['computed', 'n%=200:GOSUB n%', 1],
        ['selected', 'ON 1 GOSUB 200', 1],
        ['selected-computed', 'n%=200:ON 1 GOSUB n%', 1],
        ['guard-false', 'GOSUB 200', 0]
    ].map(([id, jump, value]) => ({
        id: 'chain-gosub-' + id,
        name: 'pending procedure GOSUB at the first chained guard (' + id + ')',
        source: source('10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END',
            '20 PROCcheck:PRINT "caller":END', '100 DEF PROCcheck', '110 ' + jump,
            '120 PRINT "after":GOTO 300', '200 IF 1 \\', '220 \\ IF ' + value + ' ENDPROC',
            '240 PRINT "sub":RETURN', '300 ENDPROC'),
        output: value ? '13:220:Not in a procedure\r\n' : 'sub\r\nafter\r\ncaller\r\n'
    })),
    {
        id: 'gosub-ordinary-early',
        name: 'ordinary inline ENDPROC reports its own record under pending GOSUB',
        source: source('10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END',
            '20 PROCcheck:PRINT "caller":END', '100 DEF PROCcheck', '110 GOSUB 200',
            '120 GOTO 300', '200 IF 1 ENDPROC', '240 RETURN', '300 ENDPROC'),
        output: '13:200:Not in a procedure\r\n'
    },
    {
        id: 'gosub-terminating',
        name: 'terminating ENDPROC reached from a GOSUB reports the terminating source record',
        source: source('10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END',
            '20 PROCtest:PRINT "back":END', '100 DEF PROCtest', '110 GOSUB 180',
            '120 GOTO 220', '180 PRINT "sub"', '220 ENDPROC'),
        output: 'sub\r\n13:220:Not in a procedure\r\n'
    },
    {
        id: 'gosub-outer-frame',
        name: "the caller's pending GOSUB permits the callee to execute ENDPROC",
        source: source('10 GOSUB 60:PRINT "back":END', '60 PROCtest:PRINT "sub":RETURN',
            '100 DEF PROCtest', '110 IF 1 \\', '220 \\ IF 1 ENDPROC', '300 ENDPROC'),
        output: 'sub\r\nback\r\n'
    },
    ...[false, true].map(local => ({
        id: local ? 'gosub-local-copyback' : 'gosub-global-unchanged',
        name: local ? 'a local handler restores its GOSUB depth and returns its formal' :
            'a failed ENDPROC never copies a RETURN formal back to a global handler',
        source: source('10 n%=1:ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";n%:END',
            '20 PROCtest(n%):PRINT ;n%:END', '100 DEF PROCtest(RETURN v%)',
            ...(local ? ['110 ON ERROR LOCAL PRINT ;ERR;":";ERL;":";REPORT$:ENDPROC'] : []),
            '120 v%=7:GOSUB 200', '130 GOTO 300', '200 IF 1 \\', '220 \\ IF 1 ENDPROC',
            '240 RETURN', '300 ENDPROC'),
        output: local ? '13:220:Not in a procedure\r\n7\r\n' : '13:220:Not in a procedure:1\r\n',
        ...(local ? {compiledWasmId: 'chain-gosub-local-copyback'} : {})
    })),
    ...[false, true].map(local => ({
        id: local ? 'gosub-inner-local' : 'gosub-inner-global',
        name: 'ENDPROC with a handler installed inside GOSUB (' + (local ? 'local' : 'global') + ')',
        source: source('10 ON ERROR PRINT "original:";ERR:END', '20 PROCcheck:END',
            '100 DEF PROCcheck', '110 GOSUB 200', '120 GOTO 300',
            '200 ON ERROR' + (local ? ' LOCAL' : '') + ' PRINT "inside:";ERR:END',
            '210 IF 1 ENDPROC', '230 RETURN', '300 ENDPROC'),
        output: local ? 'original:13\r\n' : 'inside:13\r\n'
    })),
    ...[false, true].map(fn => ({
        id: fn ? 'gosub-nested-fn' : 'gosub-nested-proc',
        name: 'the outer subroutine handler can RETURN after a nested ' + (fn ? 'FN result' : 'ENDPROC'),
        source: source('10 ON ERROR PRINT "global:";ERR:END',
            fn ? '20 PRINT ;FNcheck:END' : '20 PROCcheck:PRINT "caller":END',
            '100 DEF ' + (fn ? 'FNcheck' : 'PROCcheck'), '110 ON ERROR LOCAL PRINT "depth0":END',
            '120 GOSUB 200', '130 PRINT "back120"', fn ? '140 =3' : '140 GOTO 330',
            '200 ON ERROR LOCAL PRINT "depth1:";ERR;":";ERL;":";REPORT$:RETURN',
            '210 GOSUB 300', '220 PRINT "back210":RETURN',
            '300 ON ERROR LOCAL PRINT "depth2":END', fn ? '310 =1' : '310 IF 1 ENDPROC',
            '320 RETURN', fn ? '330 =9' : '330 ENDPROC'),
        output: fn ? 'depth1:7:310:Not in a function\r\nback120\r\n3\r\n' :
            'depth1:13:310:Not in a procedure\r\nback120\r\ncaller\r\n'
    })),
    ...[
        ['side-effect', 'FNside', 'side\r\n7:180:Not in a function:3\r\n'],
        ['undefined-name', 'missing%', '26:180:No such variable:3\r\n'],
        ['callee-error', 'FNbad', '18:270:Division by zero:3\r\n']
    ].map(([id, expression, output]) => ({
        id: 'gosub-function-' + id,
        name: 'a pending GOSUB permits FN result evaluation before testing the return frame (' + id + ')',
        source: source('10 a%=3:ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";a%:END',
            '20 PRINT ;FNwork(a%):END', '100 DEF FNwork(RETURN v%)', '110 v%=7:GOSUB 180',
            '120 =2', '180 =' + expression, '200 DEF FNside', '210 PRINT "side"', '220 =1',
            '260 DEF FNbad', '270 =1 DIV 0'),
        output
    }))
];
