// SPDX-License-Identifier: BSD-3-Clause
// Independent continuation-error probes; expected results are obtained from
// the pinned native and WASM interpreter sessions, not compiler implementation.
const join = (...lines) => lines.join('\n') + '\n';
const bs = '\\';
const handler = '10 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END';
const wrap = (...lines) => join(handler, ...lines, '100 END');
export const probes = [
    {id:'original-blank-record',source:join('10 ON ERROR GOTO 80','20 x%=1 DIV'+bs,'','70 '+bs+'0','80 PRINT ;ERR;":";ERL','90 END')},
    {id:'div-rhs-record',source:wrap('20 x%=1 DIV'+bs,'70 '+bs+'0')},
    {id:'div-lookahead-record',source:wrap('20 x%=1 DIV 0'+bs,'70 '+bs+'+1')},
    {id:'exponent-before-lookahead',source:wrap('20 x=0^-1'+bs,'70 '+bs+'+1')},
    {id:'parenthesis-before-lookahead',source:wrap('20 x%=(1 DIV 0)'+bs,'70 '+bs+'+1')},
    {id:'undefined-before-lookahead',source:wrap('20 x%=missing%'+bs,'70 '+bs+'+1')},
    {id:'undefined-after-lookahead',source:wrap('20 x%=1+'+bs,'70 '+bs+'missing%')},
    {id:'sqrt-argument-continuation',source:wrap('20 x=SQR('+bs,'70 '+bs+'-1)')},
    {id:'sqrt-closing-continuation',source:wrap('20 x=SQR(-1'+bs,'70 '+bs+')')},
    {id:'sqrt-complete-before-continuation',source:wrap('20 x=SQR(-1)'+bs,'70 '+bs+'+1')},
    {id:'three-record-div-lookahead',source:wrap('20 x%=1 DIV'+bs,'40 '+bs+'0'+bs,'70 '+bs+'+1')},
    {id:'after-return-caller-record',source:join(handler,'20 x%=FNvalue('+bs,'70 '+bs+'2) DIV 0','100 END','200 DEF FNvalue(n%)=n%')},
    {id:'callee-error-record',source:join(handler,'20 x%=FNvalue('+bs,'70 '+bs+'2)','100 END','200 DEF FNvalue(n%)=1 DIV 0')},
    {id:'first-argument-before-next',source:join(handler,'20 x=FNvalue(missing%,'+bs,'70 '+bs+'2)','100 END','200 DEF FNvalue(a,b)=a+b')},
    {id:'later-argument-record',source:join(handler,'20 x=FNvalue(1,'+bs,'70 '+bs+'missing%)','100 END','200 DEF FNvalue(a,b)=a+b')},
    {id:'mid-type-before-later-side-effect',source:join(handler,'20 x$=MID$(42,'+bs,'70 '+bs+'FNside)','100 END','200 DEF FNside','210 PRINT "unexpected"','220 =1')},
    {id:'array-bound-before-later-side-effect',source:join(handler,'15 DIM a%(1,1)','20 x=a%(2,'+bs,'70 '+bs+'FNside)','100 END','200 DEF FNside','210 PRINT "unexpected"','220 =1')},
    {id:'assignment-overflow-after-continuation',source:wrap('20 x%=1E100'+bs,'70 '+bs+'+0')},
    {id:'continued-dim-negative-bound',source:wrap('20 DIM a%('+bs,'70 '+bs+'-1)')},
    {id:'colon-after-continuation',source:wrap('20 x%=1+'+bs,'70 '+bs+'2:y%=1 DIV 0')},
    {id:'read-numeric-data-type',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA "x"')},
    {id:'read-data-undefined',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA missing%')},
    {id:'read-data-div-zero',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA 1 DIV 0')},
    {id:'read-data-overflow',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA 1E100')},
    {id:'read-data-builtin-error',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA SQR(-1)')},
    {id:'read-data-function-error',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%','100 END','200 DATA FNbad','300 DEF FNbad=1 DIV 0')},
    {id:'read-data-success-after-function',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%:x%=1 DIV 0','100 END','200 DATA FNvalue','300 DEF FNvalue=2')},
    {id:'read-data-without-continuation',source:join(handler,'70 READ n%','100 END','200 DATA 1 DIV 0')},
    {id:'unnumbered-after-rhs',source:join('ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','x%=1 DIV'+bs,bs+'0','END')},
    {id:'unnumbered-earlier-power',source:join('ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END','x=0^-1'+bs,bs+'+1','END')},
    {id:'read-success-restores-callsite',source:join(handler,'20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%:x%=1 DIV 0','100 END','200 DATA 2')},
    {id:'read-success-restores-callsite-named-data',source:join(handler,'15 d%=2','20 dummy%=1+'+bs,'30 '+bs+'1','70 READ n%:x%=1 DIV 0','100 END','200 DATA d%')},
    {id:'array-initializer-comma-before-continuation',source:wrap('15 DIM a%(0)','20 a%()=1,'+bs,'70 '+bs+'2')},
    {id:'array-initializer-comma-after-continuation',source:wrap('15 DIM a%(0)','20 a%()=1'+bs,'70 '+bs+',2')},
    {id:'array-initializer-first-value-overflow',source:wrap('15 DIM a%(1)','20 a%()=1E100,'+bs,'70 '+bs+'2')},
    {id:'array-initializer-later-value-overflow',source:wrap('15 DIM a%(1)','20 a%()=1,'+bs,'70 '+bs+'1E100')},
    {id:'array-query-axis-later-record',source:wrap('15 DIM a%(1)','20 x%=DIM(a%(),'+bs,'70 '+bs+'2)')},
    {id:'array-query-closing-record',source:wrap('15 DIM a%(1)','20 x%=DIM(a%(),2'+bs,'70 '+bs+')')},
    {id:'whole-array-shape-later-record',source:wrap('15 DIM a%(1),b%(2)','20 a%()=b%('+bs,'70 '+bs+')')},
    {id:'whole-array-type-later-record',source:join(handler,'15 DIM a%(1)','20 PROCf(a%('+bs,'70 '+bs+'))','100 END','200 DEF PROCf(a$())','210 ENDPROC')}
];
