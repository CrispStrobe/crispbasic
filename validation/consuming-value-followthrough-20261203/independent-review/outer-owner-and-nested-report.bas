FOR i%=1 TO @COUNT@
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
ON ERROR LOCAL ENDPROC
s$=STRING$(8,"a")+FNlocal$
IF s$<>STRING$(8,"a")+"Type mismatch" THEN ERROR 99,"wrong"
ENDPROC
DEF FNlocal$
ON ERROR LOCAL =REPORT$
n%=ABS(STRING$(12,"b"))
="unreached"
