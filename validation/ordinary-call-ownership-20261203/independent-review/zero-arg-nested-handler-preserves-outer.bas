t$="caller"
ON ERROR PRINT REPORT$:END
PROCtake(STRING$(128,"x"),FNsafe)
PRINT t$
END
DEF FNsafe
ON ERROR LOCAL =7
ERROR 99,"caught"
=0
DEF PROCtake(t$,n%)
PRINT ;LEN(t$);":";n%
ENDPROC
