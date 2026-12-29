REM Morning readings
DIM hour(7),level(7)
hour()=1,2,3,4,5,6,7,8
level()=22,48.5,35,90,138.5,110,156,132
ORIGIN 100,100
VDU 23,23,2;0;0;0;
VDU 5
FOR tick=1 TO 9
  GCOL 7
  LINE 100*tick,720,100*tick,0
  GCOL 0
  PLOT 0,-10,-4
  PRINT ;tick;
NEXT
FOR mark=30 TO 180 STEP 30
  GCOL 7
  LINE 900,4*mark,0,4*mark
  GCOL 0
  PLOT 0,-212,20
  PRINT mark;
NEXT
LINE 0,0,0,720
LINE 0,0,900,0
GCOL 4
FOR sample%=0 TO 7
  IF sample%=0 THEN
    MOVE 100*hour(sample%),4*level(sample%)
  ELSE
    DRAW 100*hour(sample%),4*level(sample%)
  ENDIF
NEXT
END
