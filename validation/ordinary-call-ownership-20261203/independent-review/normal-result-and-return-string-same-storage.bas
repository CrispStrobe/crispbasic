a$="caller":p$="formal"
ON ERROR PRINT REPORT$:END
b$=FNtake$(a$)
PRINT a$;":";b$;":";p$
END
DEF FNtake$(RETURN p$)
p$+="!"
=p$
