FOR row%=1 TO 9
  height%=row%
  IF row%>5 THEN height%=10-row%
  g%=5-height%
  FOR c%=1 TO 4+height%
    IF c%>g% THEN PRINT "*"; ELSE PRINT " ";
  NEXT c%
  PRINT
NEXT row%
