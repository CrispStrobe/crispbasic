PRINT "27: ";FNcoins(27)
PRINT "14: ";FNcoins(14)
END

DEF FNcoins(amount%)
LOCAL i%,receipt$,value%(),symbol$()
DIM value%(2),symbol$(2)
value%()=10,5,1
symbol$()="T","F","."
FOR i%=0 TO 2
  WHILE amount%>=value%(i%)
    receipt$+=symbol$(i%)
    amount%-=value%(i%)
  ENDWHILE
NEXT
=receipt$
