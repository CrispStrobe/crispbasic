a$="actual":n%=1:p$="formal":q=3:l$="outer"
ON ERROR PRINT ;ERR;":";a$;":";n%;":";p$;":";q;":";l$:END
s$=FNtake$(a$,n%)
END
DEF FNtake$(RETURN p$,RETURN q)
LOCAL l$
l$="inside"
ON ERROR LOCAL PRINT "wrong-local":="wrong"
p$="result":q=4294967296
="abandoned"
