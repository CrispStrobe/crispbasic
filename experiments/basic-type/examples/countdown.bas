n%=5
WHILE n%>0
  PRINT ;n%;" ";
  n%-=1
ENDWHILE
PRINT "GO"
REPEAT
  n%+=2
  PRINT ;n%;" ";
UNTIL n%=10
PRINT "DONE"
