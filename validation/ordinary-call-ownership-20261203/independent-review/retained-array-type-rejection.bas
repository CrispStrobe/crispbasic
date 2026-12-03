FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL a$()
DIM a$(0)
a$(0)=STRING$(128,"x")
ON ERROR LOCAL ENDPROC
PROCtake(a$(),FNside)
ENDPROC
DEF FNside
PRINT "wrong"
=1
DEF PROCtake(v(),n%)
ENDPROC
