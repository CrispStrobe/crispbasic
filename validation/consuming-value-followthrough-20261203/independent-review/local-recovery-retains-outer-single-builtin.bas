s$=STRING$(32,"x")
FOR i%=1 TO @COUNT@
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
ON ERROR LOCAL ENDPROC
n%=LEN(FNlocal$)
IF n%<>32 THEN ERROR 99,"wrong"
ENDPROC
DEF FNlocal$
ON ERROR LOCAL =s$
n%=SQR(s$)
="unreached"
