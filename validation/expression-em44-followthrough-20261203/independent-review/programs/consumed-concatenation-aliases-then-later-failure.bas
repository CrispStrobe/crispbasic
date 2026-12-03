FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL s$,r$,n%
ON ERROR LOCAL PROCrecord:ENDPROC
s$=STRING$(8,"a")
r$=(s$+s$)+FNfail$
ENDPROC
DEF PROCrecord
IF i%=1 THEN PRINT ;ERR;":";REPORT$
ENDPROC
DEF FNfail$
ERROR 99,"fail"
=""
