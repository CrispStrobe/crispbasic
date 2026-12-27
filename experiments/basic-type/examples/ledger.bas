REM WIDE
balance%=-525
FOR day%=1 TO 3
  FOR sale%=1 TO 2
    balance%=balance%+125
  NEXT sale%
  IF balance%<0 THEN
    PRINT "Owed: ";balance%
  ELSE
    PRINT "Paid: ";balance%
  ENDIF
NEXT day%
