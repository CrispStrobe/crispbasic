FOR i%=1 TO @COUNT@
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
ON ERROR LOCAL ENDPROC
n%=SQR(FNreport$)
ENDPROC
DEF FNreport$
ON ERROR LOCAL =REPORT$
ERROR 77,"private error"
="unreached"
