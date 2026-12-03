t$="caller"
ON ERROR PRINT REPORT$:END
PROCtake(STRING$(128,"x"),FNsafe("nested"))
PRINT t$
END
DEF FNsafe(t$)
ON ERROR LOCAL =LEN(t$)
ERROR 99,"caught"
=0
DEF PROCtake(t$,n%)
PRINT ;LEN(t$);":";n%
ENDPROC
