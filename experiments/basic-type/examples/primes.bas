FOR N%=2 TO 20
  P%=1
  IF N%>2 THEN
    FOR D%=2 TO N%-1
      IF N% MOD D%=0 THEN P%=0
    NEXT D%
  ENDIF
  IF P% THEN PRINT ;N%
NEXT N%
