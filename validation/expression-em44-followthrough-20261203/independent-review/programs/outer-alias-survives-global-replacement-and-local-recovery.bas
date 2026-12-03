FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL s$,r$,n%
ON ERROR LOCAL PROCrecord:ENDPROC
s$=STRING$(8,"a")
r$=s$+FNmut$
IF i%=1 THEN PRINT r$;":";s$
ENDPROC
DEF PROCrecord
IF i%=1 THEN PRINT ;ERR;":";REPORT$
ENDPROC
DEF FNmut$
s$="changed"
ON ERROR LOCAL =s$
ERROR 98,"local"
=""
