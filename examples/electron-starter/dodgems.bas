REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: Circuit Courier, a speed-controlled grid driving game.
PROCmain
END

DEF PROCmain
LOCAL key$,last%,now%,oldpause%,oldspeed%
MODE 1
OFF
COLOUR 0,12,16,30
COLOUR 1,50,175,95
COLOUR 2,245,80,80
COLOUR 3,240,240,225
PROCsetup
PROCnew
paused%=TRUE
PROCdraw
last%=TIME
REPEAT
  key$=INKEY$(1)
  IF key$<>"" THEN
    oldpause%=paused%:oldspeed%=speed%
    PROCcontrol(key$)
    IF oldpause%<>paused% OR oldspeed%<>speed% OR key$="r" OR key$="R" last%=TIME
    PROCdraw
  ENDIF
  now%=TIME
  IF NOT lost% AND NOT paused% AND now%-last%>=FNperiod THEN
    PROCstep
    PROCdraw
    IF pickup% SOUND 1,-9,140,1
    IF lost% SOUND 1,-12,32,8
    last%=now%
  ENDIF
UNTIL quit%
ON
COLOUR 3
CLS
PRINT "Courier parked. Thanks for driving."
ENDPROC

DEF PROCsetup
DIM dot%(18,12),dx%(3),dy%(3),avenue%(3),street%(3)
dx%()=1,0,-1,0
dy%()=0,1,0,-1
quit%=FALSE:speed%=5:best%=0
rings%=FALSE:otherBest%=0
ENDPROC

DEF PROCnew
score%=0
level%=1
lost%=FALSE
pickup%=FALSE:paused%=FALSE
PROCdistrict
ENDPROC

DEF PROCdistrict
LOCAL x%,y%
remaining%=0
REM Alternate the block sizes while preserving all 112 road cells.
avenue%()=0,6,12,18:street%()=0,4,8,12
IF level% MOD 3=2 avenue%()=0,4,14,18:street%()=0,5,8,12
IF level% MOD 3=0 avenue%()=0,7,11,18:street%()=0,3,9,12
FOR y%=0 TO 12
  FOR x%=0 TO 18
    dot%(x%,y%)=0
    IF FNroad(x%,y%) THEN
      dot%(x%,y%)=1
      remaining%+=1
    ENDIF
  NEXT
NEXT
px%=0:py%=0:pd%=0:want%=0
ex%=18:ey%=12:ed%=2
lane%=0:shift%=0:crossing%=0:destination%=0:leaving%=FALSE
dot%(0,0)=0
remaining%-=1
tick%=0
ENDPROC

DEF FNroad(x%,y%)
IF x%<0 OR x%>18 OR y%<0 OR y%>12 THEN =FALSE
IF rings% THEN
  IF (x%=9 AND ABS(y%-6)>=2) OR (y%=6 AND ABS(x%-9)>=5) THEN =TRUE
  IF FNedge(x%,y%,0) OR FNedge(x%,y%,2) OR FNedge(x%,y%,4) THEN =TRUE
  =FALSE
ENDIF
=FNavenue(x%) OR FNstreet(y%)

DEF FNedge(x%,y%,inset%)
IF x%<inset% OR x%>18-inset% OR y%<inset% OR y%>12-inset% THEN =FALSE
=(x%=inset% OR x%=18-inset% OR y%=inset% OR y%=12-inset%)

DEF FNavenue(x%)
=(x%=0 OR x%=avenue%(1) OR x%=avenue%(2) OR x%=18)

DEF FNstreet(y%)
=(y%=0 OR y%=street%(1) OR y%=street%(2) OR y%=12)

DEF FNperiod
LOCAL p%
p%=30-speed%*2-level%
IF p%<7 p%=7
=p%

DEF PROCsetSpeed(value%)
speed%=value%
IF speed%<1 speed%=1
IF speed%>9 speed%=9
ENDPROC

DEF PROCcontrol(key$)
LOCAL saved%
IF LEN(key$)=0 ENDPROC
IF key$="q" OR key$="Q" quit%=TRUE
IF (paused% OR lost%) AND (key$="T" OR key$="t") THEN
  rings%=NOT rings%
  saved%=best%:best%=otherBest%:otherBest%=saved%
  PROCnew:paused%=TRUE
ENDIF
IF key$="r" OR key$="R" PROCnew
IF key$="p" OR key$="P" OR key$=" " paused%=NOT paused%
IF key$>="1" AND key$<="9" PROCsetSpeed(VAL(key$))
IF key$="+" OR key$="=" PROCsetSpeed(speed%+1)
IF key$="-" PROCsetSpeed(speed%-1)
IF key$="b" OR key$="B" PROCsetSpeed(5)
PROCturn(key$)
ENDPROC

DEF PROCturn(key$)
LOCAL code%
IF LEN(key$)=0 ENDPROC
code%=ASC(key$)
IF rings% THEN
  IF key$="i" OR key$="I" OR key$="x" OR key$="X" OR code%=137 shift%=1
  IF key$="o" OR key$="O" OR key$="z" OR key$="Z" OR code%=136 shift%=-1
  IF key$="k" OR key$="K" OR code%=138 shift%=0
  ENDPROC
ENDIF
IF key$="d" OR key$="D" OR key$="x" OR key$="X" OR code%=137 want%=0
IF key$="w" OR key$="W" OR key$=":" OR code%=139 want%=1
IF key$="a" OR key$="A" OR key$="z" OR key$="Z" OR code%=136 want%=2
IF key$="s" OR key$="S" OR key$="/" OR code%=138 want%=3
ENDPROC

DEF FNsteer
LOCAL left%,right%
IF speed%>=7 AND tick%>0 AND FNavenue(px%) AND FNstreet(py%) THEN
  REM A fast approach requires a turn. Honour a legal queued turn first.
  left%=(pd%+1) MOD 4:right%=(pd%+3) MOD 4
  IF want%=right% AND FNroad(px%+dx%(right%),py%+dy%(right%)) THEN =right%
  IF FNroad(px%+dx%(left%),py%+dy%(left%)) THEN =left%
  =right%
ENDIF
IF FNroad(px%+dx%(want%),py%+dy%(want%)) THEN =want%
=pd%

REM The car follows each ring anticlockwise. At a bridge the speed
REM selects the number of lanes to cross. Each bridge cell is a real step.
DEF FNalong(x%,y%,lane%)
LOCAL margin%
margin%=lane%*2
IF y%=margin% AND x%<18-margin% THEN =0
IF x%=18-margin% AND y%<12-margin% THEN =1
IF y%=12-margin% AND x%>margin% THEN =2
=3

DEF FNnextLane
LOCAL target%
IF crossing%>0 THEN =destination%
target%=lane%+shift%
IF speed%<=4 target%+=shift%
IF target%<0 target%=0
IF target%>2 target%=2
=target%

DEF PROCfollowRing
IF crossing%=0 THEN
  pd%=FNalong(px%,py%,lane%)
  IF NOT leaving% AND (px%=9 OR py%=6) THEN
    destination%=FNnextLane
    crossing%=2*ABS(destination%-lane%)
    IF crossing%>0 pd%=(pd%+4+shift%) MOD 4
    shift%=0
  ENDIF
ENDIF
leaving%=FALSE
px%+=dx%(pd%):py%+=dy%(pd%)
IF crossing%>0 THEN
  crossing%-=1
  IF crossing%=0 lane%=destination%:leaving%=TRUE
ENDIF
IF crossing%=0 pd%=FNalong(px%,py%,lane%)
ENDPROC

DEF PROCstep
LOCAL oldpx%,oldpy%,oldex%,oldey%,nx%,ny%,moveenemy%
IF lost% OR paused% ENDPROC
pickup%=FALSE
oldpx%=px%:oldpy%=py%:oldex%=ex%:oldey%=ey%
IF px%=ex% AND py%=ey% THEN
  lost%=TRUE
  ENDPROC
ENDIF
IF rings% THEN
  PROCfollowRing
ELSE
  pd%=FNsteer
  IF speed%>=7 AND tick%>0 AND FNavenue(px%) AND FNstreet(py%) want%=pd%
  nx%=px%+dx%(pd%):ny%=py%+dy%(pd%)
  IF FNroad(nx%,ny%) THEN
    px%=nx%:py%=ny%
  ENDIF
ENDIF
tick%+=1
moveenemy%=(tick% MOD 2=0)
IF level%>=4 moveenemy%=(tick% MOD 3<>1)
IF level%>=8 moveenemy%=TRUE
IF moveenemy% PROCrival
IF px%=ex% AND py%=ey% lost%=TRUE
IF px%=oldex% AND py%=oldey% AND ex%=oldpx% AND ey%=oldpy% lost%=TRUE
IF lost% ENDPROC
IF dot%(px%,py%) THEN
  dot%(px%,py%)=0
  remaining%-=1
  score%+=1
  pickup%=TRUE
ENDIF
IF remaining%=0 THEN
  score%+=1
  level%+=1
  PROCdistrict
ENDIF
IF score%>best% best%=score%
ENDPROC

DEF PROCrival
LOCAL offset%,d%,nx%,ny%,value%,best%,chosen%
best%=10000:chosen%=-1
FOR offset%=0 TO 3
  d%=(offset%+tick%) MOD 4
  nx%=ex%+dx%(d%):ny%=ey%+dy%(d%)
  IF FNroad(nx%,ny%) AND d%<>(ed%+2) MOD 4 THEN
    value%=ABS(px%-nx%)+ABS(py%-ny%)
    IF value%<best% THEN
      best%=value%:chosen%=d%
    ENDIF
  ENDIF
NEXT
IF chosen%<0 chosen%=(ed%+2) MOD 4
nx%=ex%+dx%(chosen%):ny%=ey%+dy%(chosen%)
IF FNroad(nx%,ny%) THEN
  ex%=nx%:ey%=ny%:ed%=chosen%
ENDIF
ENDPROC

DEF PROCstreets
LOCAL x%,y%,gx%,gy%,i%,w%,h%
FOR i%=0 TO 3
  RECTANGLE 188+avenue%(i%)*48,168,40,616
  RECTANGLE 188,168+street%(i%)*48,904,40
NEXT
FOR y%=0 TO 2
  FOR x%=0 TO 2
    gx%=248+avenue%(x%)*48:gy%=228+street%(y%)*48
    w%=(avenue%(x%+1)-avenue%(x%))*48-80
    h%=(street%(y%+1)-street%(y%))*48-80
    RECTANGLE gx%,gy%,w%,h%
    LINE gx%,gy%,gx%+w%,gy%+h%
  NEXT
NEXT
ENDPROC

DEF PROCrings
LOCAL i%,x%,y%,w%,h%,side%,d%,tx%,ty%,nx%,ny%
FOR i%=0 TO 2
  x%=208+i%*96:y%=188+i%*96:w%=864-i%*192:h%=576-i%*192
  RECTANGLE x%-19,y%-19,w%+38,h%+38
  RECTANGLE x%+19,y%+19,w%-38,h%-38
NEXT
REM Join the lanes at four bridges. Erase the dividers at each crossing.
FOR side%=0 TO 3
  tx%=640+dx%(side%)*432:ty%=476+dy%(side%)*288
  FOR i%=0 TO 1
    nx%=tx%-dx%(side%)*96:ny%=ty%-dy%(side%)*96
    GCOL 0,0
    IF side% MOD 2=0 THEN
      RECTANGLE FILL (nx%+tx%) DIV 2-40,ty%-18,80,36
    ELSE
      RECTANGLE FILL tx%-18,(ny%+ty%) DIV 2-40,36,80
    ENDIF
    GCOL 0,1
    FOR d%=-1 TO 1 STEP 2
      x%=18*dy%(side%)*d%:y%=18*dx%(side%)*d%
      LINE tx%+x%-20*dx%(side%),ty%+y%-20*dy%(side%),nx%+x%+20*dx%(side%),ny%+y%+20*dy%(side%)
    NEXT
    tx%=nx%:ty%=ny%
  NEXT
NEXT
REM A white beacon previews the arrival cell at the upcoming bridge.
tx%=px%:ty%=py%
IF crossing%=0 THEN
  IF leaving% tx%+=dx%(pd%):ty%+=dy%(pd%)
  WHILE tx%<>9 AND ty%<>6
    d%=FNalong(tx%,ty%,lane%)
    tx%+=dx%(d%):ty%+=dy%(d%)
  ENDWHILE
ENDIF
d%=FNnextLane*2
IF tx%=9 THEN
  IF ty%<6 THEN ty%=d% ELSE ty%=12-d%
ELSE
  IF tx%<9 THEN tx%=d% ELSE tx%=18-d%
ENDIF
GCOL 0,3
CIRCLE 208+tx%*48,188+ty%*48,15
ENDPROC

DEF PROCdraw
LOCAL x%,y%,i%,dir$
CLS
GCOL 0,1
IF rings% THEN PROCrings ELSE PROCstreets
GCOL 0,3
FOR y%=0 TO 12
  FOR x%=0 TO 18
    IF dot%(x%,y%) CIRCLE FILL 208+x%*48,188+y%*48,4
  NEXT
NEXT
PROCcar(px%,py%,pd%,3)
PROCcar(ex%,ey%,ed%,2)
REM A small gauge makes speed changes visible without obscuring the road.
FOR i%=1 TO 9
  GCOL 0,1
  IF i%>speed% THEN
    RECTANGLE 1144,228+i%*40,48,20
  ELSE
    RECTANGLE FILL 1144,228+i%*40,48,20
  ENDIF
NEXT
COLOUR 1
PRINT TAB(6,0);"C I R C U I T  C O U R I E R"
COLOUR 3
PRINT TAB(2,2);"SCORE ";score%;"  BEST ";best%;"  BOARD ";level%
IF rings% THEN
  PRINT TAB(2,4);"DOTS ";remaining%;"  SPEED ";speed%;"  RING ";lane%+1;" -> ";FNnextLane+1
  COLOUR 1
  IF speed%<=4 THEN PRINT TAB(2,5);"Cross 2 lanes if possible. 5 for 1." ELSE PRINT TAB(2,5);"Auto turns. Speed 1-4 spans 2 lanes."
ELSE
  dir$=MID$("RIGHT UP    LEFT  DOWN  ",want%*6+1,6)
  PRINT TAB(2,4);"DOTS ";remaining%;"  SPEED ";speed%;"/9  QUEUE ";dir$
  IF speed%>=7 THEN
    COLOUR 2:PRINT TAB(2,5);"FAST! Must turn. B brake to 5."
  ELSE
    COLOUR 1:PRINT TAB(2,5);"At 7-9 you must turn. B brakes."
  ENDIF
ENDIF
COLOUR 3
IF rings% THEN
  PRINT TAB(1,27);"Next bridge: I in  O out  K keep"
ELSE
  PRINT TAB(1,27);"WASD/arrows or ZX:/ queue a turn"
ENDIF
PRINT TAB(1,28);"1-9 / +/- speed  P/SPACE pause"
IF paused% OR lost% THEN
  IF rings% THEN PRINT TAB(1,29);"T new game on streets" ELSE PRINT TAB(1,29);"T new game on three rings"
ELSE
  IF rings% THEN PRINT TAB(1,29);"White circle marks your destination"
ENDIF
PRINT TAB(1,30);"1 point/dot + 1/board  R reset Q quit"
IF lost% THEN
  GCOL 0,0
  RECTANGLE FILL 260,438,760,140
  GCOL 0,2
  RECTANGLE 260,438,760,140
  COLOUR 2
  PRINT TAB(11,14);"BUMP! Road closed."
  COLOUR 3
  PRINT TAB(8,16);"R: try again   Q: quit"
ELSE
  IF paused% THEN
    GCOL 0,0
    RECTANGLE FILL 244,396,792,192
    GCOL 0,1
    RECTANGLE 244,396,792,192
    COLOUR 3
    PRINT TAB(10,14);"PAUSED - choose speed"
    PRINT TAB(10,16);"White: you  Red: rival"
    PRINT TAB(10,18);"P or SPACE to drive"
  ENDIF
ENDIF
ENDPROC

DEF PROCcar(x%,y%,direction%,ink%)
LOCAL gx%,gy%
gx%=208+x%*48:gy%=188+y%*48
GCOL 0,ink%
IF direction% MOD 2=0 THEN
  RECTANGLE FILL gx%-21,gy%-13,42,26
  GCOL 0,0
  RECTANGLE FILL gx%+dx%(direction%)*8-3,gy%-10,6,20
ELSE
  RECTANGLE FILL gx%-13,gy%-21,26,42
  GCOL 0,0
  RECTANGLE FILL gx%-10,gy%+dy%(direction%)*8-3,20,6
ENDIF
ENDPROC
