DIM weights(2)
weights()=5,-2,3
PRINT "Value = ";FNvalue(weights(),4)
END

DEF FNvalue(a(),x)
LOCAL k%,total
FOR k%=DIM(a(),1) TO 0 STEP -1
  total=total*x+a(k%)
NEXT
=total
