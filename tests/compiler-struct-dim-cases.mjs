// SPDX-License-Identifier: BSD-3-Clause
const source = (...lines) => lines.join('\n') + '\n';
const onError = 'ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END';

export const structDimCases = [
    {name: 'repeated structure DIM preserves the original PRIVATE counterexample', source:
        'DIM a{text$}:a.text$="global"\nPROCp:PROCp\nPRINT "after:";a.text$\nEND\n' +
        'DEF PROCp\nPRIVATE a{}\nDIM a{text$}\na.text$+="x"\nPRINT a.text$\nENDPROC\n',
        output: 'x\r\nxx\r\nafter:global\r\n'},
    {name: 'repeated structure DIM retains scalar, nested and array-member values', source: source(
        'DIM a{x%,s$,sub{x%,s$},arr$(1)}',
        'a.x%=7:a.s$="saved":a.sub.x%=8:a.sub.s$="nested":a.arr$(1)="array"',
        'DIM a{x%,s$,sub{x%,s$},arr$(1)}',
        'PRINT ;a.x%;":";a.s$;":";a.sub.x%;":";a.sub.s$;":";a.arr$(1)', 'END'),
        output: '7:saved:8:nested:array\r\n'},
    {name: 'repeated structure DIM retains scalar formal aliases', source: source(
        'DIM a{x%,s$}', 'a.x%=7:a.s$="saved"', 'PROCp(a{})', 'PRINT ;a.x%;":";a.s$', 'END',
        'DEF PROCp(p{})', 'DIM p{x%,s$}', 'p.x%+=1:p.s$+="!"', 'ENDPROC'), output: '8:saved!\r\n'},
    {name: 'repeated structure DIM retains array formal aliases', source: source(
        'DIM a{(1) x%,s$}', 'a{(1)}.x%=7:a{(1)}.s$="saved"', 'PROCp(a{()})',
        'PRINT ;a{(1)}.x%;":";a{(1)}.s$', 'END', 'DEF PROCp(p{()})',
        'DIM p{(1) x%,s$}', 'p{(1)}.x%+=1:p{(1)}.s$+="!"', 'ENDPROC'), output: '8:saved!\r\n'},
    {name: 'repeated structure DIM from the same prototype retains data and permits self-reference', source: source(
        'DIM proto{x%,s$}', 'DIM a{}=proto{}', 'a.x%=7:a.s$="saved"', 'proto.x%=50:proto.s$="template"',
        'DIM a{}=proto{}', 'DIM a{}=a{}', 'PRINT ;a.x%;":";a.s$;":";proto.x%;":";proto.s$', 'END'),
        output: '7:saved:50:template\r\n'},
    {name: 'repeated structure DIM evaluates array bounds and preserves all elements', source: source(
        'DIM a{(FNbound) x%,s$}', 'a{(0)}.x%=4:a{(1)}.x%=7:a{(1)}.s$="saved"',
        'DIM a{(FNbound) x%,s$}', 'PRINT ;a{(0)}.x%;":";a{(1)}.x%;":";a{(1)}.s$',
        'END', 'DEF FNbound', 'PRINT "bound"', '=1'), output: 'bound\r\nbound\r\n4:7:saved\r\n'},
    {name: 'repeated structure DIM retains prototype-based array contents', source: source(
        'DIM p{x%,s$}:DIM a{(1)}=p{}', 'a{(1)}.x%=7:a{(1)}.s$="saved"',
        'p.x%=50:p.s$="prototype"', 'DIM a{(1)}=p{}', 'PRINT ;a{(1)}.x%;":";a{(1)}.s$', 'END'),
        output: '7:saved\r\n'},
    ...['y%', 'x%,y%', 'x', 'x%(1)'].map(fields => ({
        name: `repeated structure DIM rejects changed scalar layout ${fields}`,
        source: source(onError, 'DIM a{x%}', 'a.x%=7', `DIM a{${fields}}`, 'PRINT "unexpected"', 'END'),
        output: '10:4:Bad DIM statement\r\n'
    })),
    ...['(2) x%', '(0,1) x%', '(1) y%', '(1) x%,y%'].map(declaration => ({
        name: `repeated structure DIM rejects changed array declaration ${declaration}`,
        source: source(onError, 'DIM a{(1) x%}', 'a{(1)}.x%=7', `DIM a{${declaration}}`, 'PRINT "unexpected"', 'END'),
        output: '10:4:Bad DIM statement\r\n'
    })),
    {name: 'repeated structure DIM rejects changed member-array dimensions', source: source(
        onError, 'n%=1:DIM a{v%(n%)}', 'a.v%(1)=7', 'n%=2:DIM a{v%(n%)}', 'END'),
        output: '10:4:Bad DIM statement\r\n'},
    {name: 'repeated structure DIM checks prototype identity independently of equal member layouts', source: source(
        onError, 'DIM a{x%,s$},p{x%,s$}', 'a.x%=7:a.s$="saved"', 'DIM a{}=p{}', 'END'),
        output: '10:4:Bad DIM statement\r\n'},
    {name: 'repeated structure DIM evaluates every array bound before shape comparison', source: source(
        onError, 'DIM a{(1,1) x%}', 'DIM a{(2,FNbound) x%}', 'END', 'DEF FNbound',
        'PRINT "bound"', '=1'), output: 'bound\r\n10:3:Bad DIM statement\r\n'},
    {name: 'repeated structure DIM evaluates member bounds before comparing earlier fields', source: source(
        onError, 'DIM a{x%,v%(1)}', 'DIM a{y%,v%(FNfail)}', 'END', 'DEF FNfail',
        'PRINT "bound"', 'ERROR 99,"bound"', '=1'), output: 'bound\r\n99:7:bound\r\n'},
    {name: 'repeated structure DIM evaluates member bounds before comparing array shapes', source: source(
        onError, 'DIM a{(1) x%(1)}', 'DIM a{(2) x%(FNfail)}', 'END', 'DEF FNfail',
        'PRINT "bound"', 'ERROR 99,"bound"', '=1'), output: 'bound\r\n99:7:bound\r\n'},
    ...[
        ['nested inline to another prototype', 'DIM p{x%}:DIM a{sub{x%}}', 'DIM a{sub{}=p{}}', false],
        ['nested prototype to inline', 'DIM p{x%}:DIM a{sub{}=p{}}', 'DIM a{sub{x%}}', false],
        ['nested inline to its own prototype', 'DIM a{sub{x%}}', 'DIM a{sub{}=a.sub{}}', true],
        ['nested repeated prototype', 'DIM p{x%}:DIM a{sub{}=p{}}', 'DIM a{sub{}=p{}}', true],
        ['nested different prototype', 'DIM p{x%},q{x%}:DIM a{sub{}=p{}}', 'DIM a{sub{}=q{}}', false],
        ['scalar prototype to matching inline', 'DIM p{x%}:DIM a{}=p{}', 'DIM a{x%}', true],
        ['array prototype to matching inline', 'DIM p{x%}:DIM a{(1)}=p{}', 'DIM a{(1) x%}', false],
        ['scalar different prototype', 'DIM p{x%},q{x%}:DIM a{}=p{}', 'DIM a{}=q{}', false]
    ].map(([label, first, second, accepted]) => ({
        name: `repeated structure DIM distinguishes ${label}`,
        source: source(onError, first, second, 'PRINT "accepted"', 'END'),
        output: accepted ? 'accepted\r\n' : '10:3:Bad DIM statement\r\n'
    })),
    {name: 'repeated structure DIM resolves missing prototypes before shape comparison', source: source(
        onError, 'DIM a{(1) x%}', 'DIM a{(2)}=missing{}', 'END'), output: '6:3:Type mismatch\r\n'},
    ...['DIM a{(-1) x%}', 'DIM a{(1) x%(-1)}'].map(statement => ({
        name: `repeated structure DIM rejects negative bounds in ${statement}`,
        source: source(onError, 'DIM a{(1) x%}', statement, 'END'), output: '10:3:Bad DIM statement\r\n'
    })),
    {name: 'repeated structure DIM preserves an outer constructor across a handled bound-function error', source: source(
        'DIM a{(FNbound) x%}', 'a{(1)}.x%=7', 'DIM a{(FNbound) x%}', 'PRINT ;a{(1)}.x%', 'END',
        'DEF FNbound', 'ON ERROR LOCAL =1', 'ERROR 99,"bound"', '=0'), output: '7\r\n'}
];

export const structDimAllocationCases = [
    ...[
        ['completed mismatched nested layout', 'DIM a{text$,sub{label$},arr$(2)}'],
        ['partial nested layout before a bound error', 'DIM a{text$,sub{label$,arr$(1)},bad%(1 DIV 0)}'],
        ['partial nested layout before a prototype error', 'DIM a{text$,sub{label$,arr$(1)},bad{}=missing{}}']
    ].map(([label, declaration]) => ({
        name: `repeated structure DIM frees ${label}`, allocationProbe: true,
        source: source('DIM a{text$}:a.text$="preserved"', 'FOR i%=1 TO 10', 'PROCtry', 'NEXT',
            'IF a.text$<>"preserved" THEN ERROR 99,"lost original structure"', 'PRINT "clean"', 'END',
            'DEF PROCtry', 'ON ERROR LOCAL ENDPROC', declaration, 'ENDPROC'), output: 'clean\r\n'
    })),
    {name: 'repeated structure DIM frees rejected array prototypes', allocationProbe: true,
        source: source('DIM a{(1) text$}:a{(1)}.text$="preserved"', 'FOR i%=1 TO 10', 'PROCtry', 'NEXT',
            'IF a{(1)}.text$<>"preserved" THEN ERROR 99,"lost original array"', 'PRINT "clean"', 'END',
            'DEF PROCtry', 'ON ERROR LOCAL ENDPROC', 'DIM a{(2) text$,sub{label$},arr$(2)}', 'ENDPROC'),
        output: 'clean\r\n'}
];
