import {readFile} from 'node:fs/promises';
const lines=(...v)=>v.join('\n')+'\n';
const loop=(setup,call,defs)=>lines('FOR i%=1 TO 25','PROCattempt','NEXT','PRINT "done"','END',
 'DEF PROCattempt',...setup,'ON ERROR LOCAL ENDPROC',call,'ENDPROC',...defs);
export const cases=[
 {name:'return-copyback-failure-residual',allocation:true,source:await readFile(new URL('./return-copyback-failure-residual.bas',import.meta.url),'utf8')},
 {name:'return-array-copyback-before-later-conversion',allocation:true,source:loop(['LOCAL a$(),n%','DIM a$(0)','a$(0)="caller":n%=1'],
  'PROCtake(a$(),n%)',['DEF PROCtake(RETURN p$(),RETURN q)','p$(0)=STRING$(128,"result"):q=1E100','ENDPROC'])},
 {name:'function-string-result-before-copyback-error',allocation:true,source:loop(['LOCAL n%','n%=1'],
  's$=FNtake$(n%)',['DEF FNtake$(RETURN q)','q=1E100','=STRING$(128,"fn-result")'])},
 {name:'completed-reverse-string-copyback-before-failure',allocation:true,source:loop(['LOCAL a$,n%','a$="caller":n%=1'],
  'PROCtake(n%,a$)',['DEF PROCtake(RETURN q,RETURN p$)','p$=STRING$(128,"result"):q=1E100','ENDPROC'])},
 {name:'own-local-handler-recovers-copyback',source:lines('a$="caller":n%=1','ON ERROR PRINT REPORT$:END',
  'PROCtake(a$,n%)','PRINT a$;":";n%','END','DEF PROCtake(RETURN p$,RETURN q)',
  'ON ERROR LOCAL q=2:ENDPROC','p$="result":q=1E100','ENDPROC')},
 {name:'own-local-handler-recovers-function-copyback',source:lines('n%=1','ON ERROR PRINT REPORT$:END',
  's$=FNtake$(n%)','PRINT s$;":";n%','END','DEF FNtake$(RETURN q)',
  'ON ERROR LOCAL q=2:="handled"','q=1E100','="abandoned"')},
 {name:'copyback-error-partial-state',source:lines('a$="caller":n%=1:p$="formal":q=3',
  'ON ERROR PRINT ;ERR;":";a$;":";n%;":";p$;":";q:END',
  'PROCtake(n%,a$)','END','DEF PROCtake(RETURN q,RETURN p$)','p$="written":q=1E100','ENDPROC')},
 {name:'nested-function-result-before-inner-copyback-error',allocation:true,source:loop(['LOCAL n%','n%=1'],
  'PROCtake(STRING$(128,"outer"),FNfail$(n%))',['DEF FNfail$(RETURN q)','q=1E100','=STRING$(128,"inner")',
   'DEF PROCtake(p$,t$)','ENDPROC'])},
 {name:'normal-result-and-return-string-same-storage',source:lines('a$="caller":p$="formal"','ON ERROR PRINT REPORT$:END',
  'b$=FNtake$(a$)','PRINT a$;":";b$;":";p$','END','DEF FNtake$(RETURN p$)','p$+="!"','=p$')},
 {name:'global-handler-copyback-rethrow',allocation:true,source:loop(['LOCAL n%','n%=1'],
  's$=FNtake$(n%)',['DEF FNtake$(RETURN q)','ON ERROR LOCAL RESTORE ERROR:ERROR 77,"copyback"','q=1E100','=STRING$(128,"result")'])}
];
