FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL s$,r$,n%
ON ERROR LOCAL PROCrecord:ENDPROC
s$=STRING$(8,"a")
n%=LEN(s$+FNsafe$)+FNfail
ENDPROC
DEF PROCrecord
IF i%=1 THEN PRINT ;ERR;":";REPORT$
ENDPROC
DEF FNsafe$
ON ERROR LOCAL ="tail"
ERROR 98,"local"
=""
DEF FNfail
ERROR 99,"fail"
=0
