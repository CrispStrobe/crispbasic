n%=1
ON ERROR PRINT REPORT$:END
s$=FNtake$(n%)
PRINT s$;":";n%
END
DEF FNtake$(RETURN q)
ON ERROR LOCAL q=2:="handled"
q=4294967296
="abandoned"
