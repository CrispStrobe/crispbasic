REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: palm island and a changing animated sea.
PROCmain
END

DEF PROCmain
LOCAL key$,last%,now%,elapsed,redraw%
MODE 9
OFF
PROCislandScene
last%=TIME:redraw%=TRUE
REPEAT
  IF redraw% PROCislandSea(islandTick%)
  key$=FNislandUpper$(INKEY$(5))
  now%=TIME:elapsed=1.0*now%-last%:last%=now%
  IF elapsed<0 elapsed+=4294967296
  PROCislandAdvance(elapsed)
  PROCislandControl(key$)
  redraw%=(key$<>"" OR NOT islandPaused%)
UNTIL key$="Q"
ON
ENDPROC

DEF PROCislandInit
islandBoatVisible%=FALSE:islandWind%=FALSE:islandPaused%=FALSE
islandTick%=0:islandHold%=0
PROCislandWeather(0)
ENDPROC

DEF PROCislandWeather(tick%)
islandLight%=islandHold%
IF islandLight%=0 islandLight%=1+(tick% DIV 1200) MOD 3
islandRough%=islandWind% OR (tick% MOD 3600>=2400)
islandLean=4*SIN(tick%*PI/200)
IF islandRough% islandLean=19*SIN(tick%*PI/100)
ENDPROC

DEF PROCislandControl(key$)
IF LEN(key$)<>1 ENDPROC
key$=FNislandUpper$(key$)
IF key$="P" OR key$=" " islandPaused%=NOT islandPaused%
IF key$="T" islandWind%=NOT islandWind%
IF key$="B" islandBoatVisible%=NOT islandBoatVisible%
IF INSTR("123",key$)>0 islandHold%=VAL(key$)
IF key$="A" islandHold%=0
PROCislandWeather(islandTick%)
ENDPROC

DEF PROCislandAdvance(elapsed)
IF elapsed<=0 OR islandPaused% ENDPROC
islandTick%=(islandTick%+elapsed) MOD 28800
PROCislandWeather(islandTick%)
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
PROCislandInit
COLOUR 0,10,20,40
COLOUR 7,235,243,248
COLOUR 8,80,220,202
COLOUR 9,255,201,85
COLOUR 128:COLOUR 7
CLS
COLOUR 8
PRINT TAB(1,0);"ISLAND"
COLOUR 7
PRINT TAB(1,2);"1 day   2 dusk   3 night   A cycle"
PRINT TAB(1,30);"P pause   T add wind   B boat   Q quit"
ENDPROC

DEF PROCislandPalette
CASE islandLight% OF
  WHEN 1
    islandTime$="Day"
    COLOUR 1,22,67,128:COLOUR 2,32,111,68:COLOUR 3,255,231,161
    COLOUR 4,72,185,223:COLOUR 5,127,212,225:COLOUR 6,166,230,231
    COLOUR 10,85,178,217:COLOUR 11,248,250,214:COLOUR 12,109,71,42
    COLOUR 13,77,174,98:COLOUR 14,235,90,53
  WHEN 2
    islandTime$="Dusk"
    COLOUR 1,58,49,104:COLOUR 2,24,47,58:COLOUR 3,255,182,113
    COLOUR 4,119,84,161:COLOUR 5,224,110,150:COLOUR 6,255,156,112
    COLOUR 10,149,99,164:COLOUR 11,255,234,155:COLOUR 12,57,38,60
    COLOUR 13,42,78,83:COLOUR 14,235,91,96
  WHEN 3
    islandTime$="Night"
    COLOUR 1,12,31,64:COLOUR 2,7,21,43:COLOUR 3,143,176,196
    COLOUR 4,23,36,78:COLOUR 5,37,57,104:COLOUR 6,55,83,136
    COLOUR 10,47,85,137:COLOUR 11,221,249,252:COLOUR 12,8,20,43
    COLOUR 13,14,43,63:COLOUR 14,74,130,172
ENDCASE
ENDPROC

DEF PROCislandSky(tick%)
LOCAL i%,x%,y%,cloud%
GCOL 0,4:RECTANGLE FILL 0,512,1279,382
GCOL 0,5:RECTANGLE FILL 0,512,1279,156
GCOL 0,6:RECTANGLE FILL 0,512,1279,74
IF islandLight%=3 THEN
  FOR i%=1 TO 90
    x%=16+(i%*557+i%*i%*19) MOD 1248
    y%=550+(i%*277+i%*i%*31) MOD 326
    GCOL 0,3
    IF (i%+tick% DIV 25) MOD 7=0 GCOL 0,11
    PLOT 69,x%,y%
    IF i% MOD 11=0 LINE x%-5,y%,x%+5,y%:LINE x%,y%-5,x%,y%+5
  NEXT
  GCOL 0,11:CIRCLE FILL 1072,766,56
  GCOL 0,4:CIRCLE FILL 1051,780,49
ELSE
  cloud%=168+64*SIN(tick%*PI/1200)
  GCOL 0,11
  FOR i%=0 TO 3
    CIRCLE FILL cloud%+i%*42,766+(i% MOD 2)*12,33
  NEXT
  IF islandLight%=1 THEN
    CIRCLE FILL 1072,740,52
  ELSE
    CIRCLE FILL 1072,564,72
    GCOL 0,6
    FOR i%=0 TO 3
      RECTANGLE FILL 986,520+i%*10,170,4
    NEXT
  ENDIF
ENDIF
ENDPROC

DEF PROCislandStatus
LOCAL mode$,wind$,motion$
mode$="Cycle"
IF islandHold%<>0 mode$="Fixed"
motion$="Running"
IF islandPaused% motion$="Paused"
wind$="Calm"
IF islandRough% wind$="Gusts"
IF islandWind% wind$="Wind on"
COLOUR 9
PRINT TAB(10,0);SPC(29)
PRINT TAB(10,0);islandTime$;TAB(19,0);mode$;TAB(29,0);motion$
COLOUR 8
PRINT TAB(1,28);SPC(38)
PRINT TAB(1,28);"Sea: ";wind$;TAB(17,28);"Boat: ";
IF islandBoatVisible% THEN PRINT "on"; ELSE PRINT "off";
COLOUR 7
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
GCOL 0,13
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
GCOL 0,12
px=x:py=y
lean+=islandLean
FOR step%=1 TO 12
  part=step%/12
  tx=x+lean*part*part
  ty=y+height*part
  MOVE px-6,py:MOVE px+6,py
  PLOT 85,tx-6,ty:PLOT 85,tx+6,ty
  px=tx:py=ty
NEXT
GCOL 0,2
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
LOCAL row%,x%,y,shift%,length%
PROCislandWeather(tick%)
PROCislandPalette
PROCislandSky(tick%)
GCOL 0,1
RECTANGLE FILL 0,128,1279,384
GCOL 0,10
FOR row%=0 TO 7
  shift%=(tick% DIV (4+row%)+row%*53) MOD 128
  FOR x%=-128 TO 1280 STEP 128
    y=12+FNwaveY(x%,row%,tick%)
    IF islandRough% y+=8*SIN(x%/44-tick%/19)
    LINE x%+shift%,y,x%+shift%+56,y+3*SIN(tick%/43+row%)
    IF islandRough% LINE x%+shift%+16,y-8,x%+shift%+64,y-4
  NEXT
NEXT
REM Broken streaks broaden beneath the sun or moon toward the viewer.
FOR row%=0 TO 38
  y=500-row%*9
  x%=1072+18*SIN(row%*17+tick%*PI/160)
  length%=18+row%+15*SIN(row%*11-tick%*PI/80)
  GCOL 0,3
  IF row% MOD 3=0 GCOL 0,11
  LINE x%-length%,y,x%+length%,y
NEXT
GCOL 0,3
LINE 0,512,1279,512
PROCislandLand
IF islandBoatVisible% PROCislandSail(tick%)
PROCislandStatus
ENDPROC

DEF PROCislandSail(tick%)
PROCislandBoat(tick%)
GCOL 0,11
MOVE boatX-64,boatY
DRAW boatX-40,boatY-24
DRAW boatX+48,boatY-24
DRAW boatX+72,boatY
DRAW boatX-64,boatY
LINE boatX,boatY,boatX,boatY+112
MOVE boatX-6,boatY+108
MOVE boatX-6,boatY+20
PLOT 85,boatX-64,boatY+20
GCOL 0,14
MOVE boatX+6,boatY+82
MOVE boatX+6,boatY+20
PLOT 85,boatX+48,boatY+20
ENDPROC

DEF FNislandUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
