PROCtry
PRINT "outside"
END
DEF PROCtry
LOCAL s{}
DIM s{text$}
s.text$="live"
ON ERROR LOCAL PRINT ;ERR;":";s.text$:ENDPROC
PROCouter(s{},FNinner(s{}))
ENDPROC
DEF FNinner(p{})
ON ERROR LOCAL RESTORE ERROR:ERROR 77,"rethrown"
ERROR 66,"first"
=0
DEF PROCouter(q{},n)
ENDPROC
