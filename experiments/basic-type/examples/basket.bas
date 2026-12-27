PRINT "Basket: ";FNcost(3)
END

DEF FNcost(quantity%)
LOCAL prices%()
DIM prices%(2)
prices%()=4,6,9
=SUM(prices%())*quantity%
