a$="actual":n%=1:p$="formal":q=3:l$="outer"
ON ERROR PRINT "outer:";REPORT$:END
s$=FNtake$(a$,n%)
PRINT s$;":";a$;":";n%;":";p$;":";q;":";l$
END
DEF FNtake$(RETURN p$,RETURN q)
LOCAL l$
l$="inside"
ON ERROR LOCAL p$="handled":q=2:=p$
=FNbad$
DEF FNbad$
ERROR 99,"expression"
=""
