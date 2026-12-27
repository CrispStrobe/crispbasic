DIM bins%(2)
bins%()=4,7,12
PROCrestock(bins%(),2)
PRINT "New stock"
FOR k%=0 TO 2
  PRINT bins%(k%);
NEXT
PRINT
PRINT "Total: ";SUM(bins%())
END

DEF PROCrestock(items%(),extra%)
LOCAL i%
FOR i%=0 TO DIM(items%(),1)
  items%(i%)+=extra%
NEXT
ENDPROC
