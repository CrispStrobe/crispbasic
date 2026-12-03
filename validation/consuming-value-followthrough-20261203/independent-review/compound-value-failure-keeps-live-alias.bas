s$="live"
FOR i%=1 TO @COUNT@
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
ON ERROR LOCAL ENDPROC
s$+=FNnumber
ENDPROC
DEF FNnumber
=7
