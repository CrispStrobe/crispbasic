a$="first":b$="second"
ON ERROR PRINT REPORT$:END
PROCtake(a$,b$)
PRINT a$;":";b$
END
DEF PROCtake(RETURN b$,RETURN a$)
b$+="!":a$+="?"
ENDPROC
