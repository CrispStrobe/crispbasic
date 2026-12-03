FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL a$(),n%
DIM a$(0)
a$(0)="caller":n%=1
ON ERROR LOCAL ENDPROC
PROCtake(a$(),n%)
ENDPROC
DEF PROCtake(RETURN p$(),RETURN q)
p$(0)=STRING$(128,"result"):q=4294967296
ENDPROC
