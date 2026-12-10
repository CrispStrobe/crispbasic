REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a turnable cassette and side B guide.
PROCmain
END

DEF PROCmain
LOCAL key$,flipped%
MODE 1
OFF
COLOUR 0,9,18,30
COLOUR 1,103,216,172
COLOUR 2,255,204,102
COLOUR 3,234,240,249
flipped%=FALSE
REPEAT
  PROCside(flipped%)
  key$=GET$
  IF key$="q" OR key$="Q" ON:ENDPROC
  IF key$=CHR$(136) OR key$="b" OR key$="B" THEN
    flipped%=FALSE
  ELSE
    IF flipped% ON:ENDPROC
    flipped%=TRUE
  ENDIF
UNTIL FALSE
ENDPROC

DEF PROCside(flipped%)
LOCAL i%,x%,angle,spool%,side$
CLS
side$="A"
IF flipped% side$="B"
COLOUR 1:PRINT TAB(2,1);"MESSAGE - turning the page"
GCOL 0,1
RECTANGLE 204,510,872,384
RECTANGLE 216,522,848,360
GCOL 0,3
RECTANGLE FILL 260,578,760,244
GCOL 0,2:RECTANGLE FILL 260,786,760,36
FOR i%=0 TO 1
  x%=438+404*i%
  spool%=100
  IF (i%=0)<>flipped% spool%=70
  GCOL 0,0:CIRCLE FILL x%,686,spool%
  GCOL 0,3:CIRCLE FILL x%,686,42
  GCOL 0,0
  FOR angle=0 TO 5
    CIRCLE FILL x%+26*COS(angle*PI/3),686+26*SIN(angle*PI/3),8
  NEXT
NEXT
GCOL 0,0
RECTANGLE FILL 550,646,180,80
COLOUR 2:PRINT TAB(17,10);"SIDE ";side$
COLOUR 3
IF NOT flipped% THEN
  PRINT TAB(2,18);"Side A has reached the end."
  PRINT TAB(2,20);"Stop the recorder and turn the tape"
  PRINT TAB(2,21);"over without rewinding. Now play"
  PRINT TAB(2,22);"the next side from the other reel."
  PRINT TAB(2,25);"Here a key does the turning for you."
  COLOUR 2:PRINT TAB(2,28);"Space flip   Q finish"
ELSE
  PRINT TAB(2,17);"Five more demonstrations"
  PRINT TAB(3,19);"PATTERNS       Find a symmetry"
  PRINT TAB(3,20);"MARSLANDER     Fly a delivery"
  PRINT TAB(3,21);"BUGZAP         Time a shot"
  PRINT TAB(3,22);"ISLAND         Change the wind"
  PRINT TAB(3,23);"PLANETS        Explore depth"
  COLOUR 1
  IF Z%=&454C53 AND T%=8 THEN
    PRINT TAB(2,26);"Next on your tour is PATTERNS."
  ELSE
    PRINT TAB(2,26);"In INTRO type G, Return, then 2."
  ENDIF
  COLOUR 2:PRINT TAB(2,28);"Space finish   B turn back   Q quit"
ENDIF
ENDPROC
