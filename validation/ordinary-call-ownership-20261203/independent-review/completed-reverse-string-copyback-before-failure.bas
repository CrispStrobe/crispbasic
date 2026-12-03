FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL a$,n%
a$="caller":n%=1
ON ERROR LOCAL ENDPROC
PROCtake(n%,a$)
ENDPROC
DEF PROCtake(RETURN q,RETURN p$)
p$=STRING$(128,"result"):q=1E100
ENDPROC
