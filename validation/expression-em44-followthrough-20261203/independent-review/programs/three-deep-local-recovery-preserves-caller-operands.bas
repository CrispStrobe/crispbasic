FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL s$,r$,n%
ON ERROR LOCAL PROCrecord:ENDPROC
r$="prefix"+FNouter$
IF i%=1 THEN PRINT r$
ENDPROC
DEF PROCrecord
IF i%=1 THEN PRINT ;ERR;":";REPORT$
ENDPROC
DEF FNouter$
ON ERROR LOCAL =LEFT$("abcdef",FNlength)
ERROR 97,"outer"
=""
DEF FNlength
ON ERROR LOCAL =LEN("x"+FNinner$)
ERROR 98,"length"
=0
DEF FNinner$
ON ERROR LOCAL ="yz"
ERROR 99,"inner"
=""
