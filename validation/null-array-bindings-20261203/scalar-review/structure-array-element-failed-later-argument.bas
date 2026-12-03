FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL a{()},p{}
DIM a{(1) text$}
a{(1)}.text$=STRING$(128,"x")
ON ERROR LOCAL ENDPROC
PROCtake(a{(1)},FNfail)
ENDPROC
DEF FNfail
ERROR 99,"later"
=0
DEF PROCtake(p{},n%)
ENDPROC
