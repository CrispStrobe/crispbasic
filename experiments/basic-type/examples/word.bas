word$=""
FOR i%=0 TO 5
  word$+=CHR$(65+i%)
NEXT
PRINT word$;":";LEN(word$)
