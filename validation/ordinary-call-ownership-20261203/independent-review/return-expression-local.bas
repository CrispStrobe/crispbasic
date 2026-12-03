n%=1
ON ERROR PRINT "outer:";REPORT$:END
s$=FNtake$(n%)
PRINT s$;":";n%
END
DEF FNtake$(RETURN q)
ON ERROR LOCAL q=2:="handled"
=FNbad$
DEF FNbad$
ERROR 99,"expression"
=""
