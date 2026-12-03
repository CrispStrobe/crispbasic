ON ERROR PRINT ERR:END
a%=3:b%=4
PRINT ;(a%+b%)*(a%-b%) DIV (b%-a%);":";FNvalue$(5)+1
END
DEF FNvalue$(n%)
=n%*2
