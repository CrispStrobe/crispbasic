s$="caller"
ON ERROR PRINT REPORT$:END
PROCtake("first","second")
PRINT s$
END
DEF PROCtake(s$,s$)
PRINT s$
ENDPROC
