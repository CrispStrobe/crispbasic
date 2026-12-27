DIM paint$(3)
paint$()="red","green","blue","gold"
warm%=%1001
cool%=%0110
PRINT "Warm: " FNcolours(paint$(),warm%)
PRINT "Cool: " FNcolours(paint$(),cool%)
PRINT "Together: " FNcolours(paint$(),warm% OR cool%)
IF warm% AND cool% THEN
  PRINT "Shared colours"
ELSE
  PRINT "No overlap"
ENDIF
END

DEF FNcolours(names$(),choices%)
LOCAL n%,text$
FOR n%=0 TO 3
  IF choices% AND (1<<n%) text$+=names$(n%)+"/"
NEXT
=LEFT$(text$)
