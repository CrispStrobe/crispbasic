REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: palm island and a changing animated sea.
PROCmain
END

DEF PROCmain
LOCAL key$,last%,now%,elapsed,tick%,paused%,rough%
MODE 1
OFF
islandBoatVisible%=FALSE
islandRough%=FALSE
PROCislandScene
tick%=0:paused%=FALSE:rough%=FALSE:last%=TIME
REPEAT
  now%=TIME:elapsed=1.0*now%-last%:last%=now%
  IF elapsed<0 elapsed+=4294967296
  IF NOT paused% tick%=(tick%+elapsed) MOD 9600
  islandRough%=rough% OR (tick% MOD 3600>=2400)
  PROCislandSea(tick%)
  COLOUR 3
  PRINT TAB(1,28);"Sea: ";
  IF islandRough% THEN PRINT "rough "; ELSE PRINT "calm  ";
  IF paused% THEN PRINT "   PAUSED "; ELSE PRINT "          ";
  key$=FNislandUpper$(INKEY$(5))
  IF key$="P" OR key$=" " paused%=NOT paused%
  IF key$="T" rough%=NOT rough%
  IF key$="B" islandBoatVisible%=NOT islandBoatVisible%
UNTIL key$="Q"
ON
ENDPROC

DEF FNcoastY(x)
=472+20*SIN(x*PI/640)+12*SIN(x*PI/160)

DEF FNwaveY(x,row%,tick%)
=144+row%*48+9*SIN(x/88+tick%*2*PI/320+row%)

DEF PROCislandBoat(tick%)
LOCAL phase
phase=2*PI*(tick% MOD 2400)/2400
boatX=640+384*SIN(phase)
boatY=260+12*SIN(phase*3)
ENDPROC

DEF PROCislandScene
LOCAL i%
islandBoatVisible%=FALSE:islandRough%=FALSE
COLOUR 0,74,182,204
COLOUR 1,13,44,94
COLOUR 2,35,111,63
COLOUR 3,250,225,164
COLOUR 128
CLS
COLOUR 1
PRINT TAB(1,0);"ISLAND - palms and a changing sea"
PRINT TAB(1,2);"Watch the wind move across the water."
GCOL 0,3
CIRCLE FILL 1072,740,52
FOR i%=0 TO 2
  CIRCLE FILL 150+i%*42,768+(i% MOD 2)*12,35
NEXT
GCOL 0,1
RECTANGLE FILL 0,0,1279,512
COLOUR 129
COLOUR 3
PRINT TAB(1,29);"P pause   T add wind   B boat"
PRINT TAB(1,30);"Q quit    The sea changes over time."
PROCislandLand
ENDPROC

DEF PROCislandLand
LOCAL x%,offset,height,coast
GCOL 0,3
FOR x%=300 TO 980 STEP 4
  offset=(x%-640)/340
  height=56*SQR(1-offset*offset)
  coast=FNcoastY(x%)-16
  RECTANGLE FILL x%,coast-height/2,4,1.5*height
NEXT
GCOL 0,2
FOR x%=340 TO 940 STEP 4
  offset=(x%-640)/300
  height=44*SQR(1-offset*offset)
  RECTANGLE FILL x%,FNcoastY(x%)+8,4,height
NEXT
PROCislandPalm(484,492,226,-40)
PROCislandPalm(650,504,286,40)
PROCislandPalm(802,480,206,25)
ENDPROC

DEF PROCislandPalm(x,y,height,lean)
LOCAL step%,part,px,py,tx,ty,leaf%,angle,tipx,tipy
GCOL 0,2
px=x:py=y
FOR step%=1 TO 12
  part=step%/12
  tx=x+lean*part*part
  ty=y+height*part
  LINE px-5,py,tx-5,ty
  LINE px,py,tx,ty
  LINE px+5,py,tx+5,ty
  px=tx:py=ty
NEXT
FOR leaf%=0 TO 6
  angle=PI*(0.1+leaf%*0.145)
  tipx=tx+136*COS(angle)
  tipy=ty+38*SIN(angle)-36
  MOVE tx,ty
  MOVE (tx+tipx)/2,ty+46*SIN(angle)+7
  PLOT 85,tipx,tipy
  MOVE tx,ty
  MOVE (tx+tipx)/2,ty+46*SIN(angle)-11
  PLOT 85,tipx,tipy
NEXT
GCOL 0,3
CIRCLE FILL tx-9,ty-10,7
CIRCLE FILL tx+8,ty-7,7
ENDPROC

DEF PROCislandSea(tick%)
LOCAL row%,x%,y,shift%,rough%
REM Scene-only callers get the calm default; main controls the wind flag.
GCOL 0,1
RECTANGLE FILL 0,112,1279,400
GCOL 0,0
FOR row%=0 TO 7
  shift%=(tick% DIV (4+row%)+row%*53) MOD 128
  FOR x%=-128 TO 1280 STEP 128
    y=FNwaveY(x%,row%,tick%)
    IF islandRough% y+=8*SIN(x%/44-tick%/19)
    LINE x%+shift%,y,x%+shift%+56,y+3*SIN(tick%/43+row%)
    IF islandRough% LINE x%+shift%+16,y-8,x%+shift%+64,y-4
  NEXT
NEXT
GCOL 0,3
LINE 0,512,1279,512
PROCislandLand
IF islandBoatVisible% PROCislandSail(tick%)
ENDPROC

DEF PROCislandSail(tick%)
PROCislandBoat(tick%)
GCOL 0,3
MOVE boatX-64,boatY
DRAW boatX-40,boatY-24
DRAW boatX+48,boatY-24
DRAW boatX+72,boatY
DRAW boatX-64,boatY
LINE boatX,boatY,boatX,boatY+112
MOVE boatX-6,boatY+108
MOVE boatX-6,boatY+20
PLOT 85,boatX-64,boatY+20
GCOL 0,2
MOVE boatX+6,boatY+82
MOVE boatX+6,boatY+20
PLOT 85,boatX+48,boatY+20
ENDPROC

DEF FNislandUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
