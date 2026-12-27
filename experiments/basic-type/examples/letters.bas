letters$=""
FOR i%=0 TO 5
  letters$+=CHR$(65+i%)
NEXT
PRINT letters$;":";LEN(letters$)
