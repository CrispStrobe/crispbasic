FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL n%
n%=1
ON ERROR LOCAL ENDPROC
s$=FNtake$(n%)
ENDPROC
DEF FNtake$(RETURN q)
q=1E100
=STRING$(128,"fn-result")
