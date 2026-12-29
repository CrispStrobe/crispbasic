INPUT "Items, people" items%,people%
IF people%>0 THEN
  PRINT "Each gets ";items% DIV people%
  PRINT "Left over ";items% MOD people%
ELSE
  PRINT "Need at least one person"
ENDIF
