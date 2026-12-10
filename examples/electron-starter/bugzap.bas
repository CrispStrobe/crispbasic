REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: Bugzap, a sparse beam-and-bug arcade game.
PROCmain
END

DEF PROCmain
LOCAL key$,now%,last%,debt%,steps%,paint%,before%,oldscore%
MODE 1
OFF
COLOUR 0,0,0,0
COLOUR 1,235,235,235
COLOUR 2,255,224,80
COLOUR 3,255,255,255
PROCsetup
PROCnew
PROCdraw
last%=TIME:debt%=0:paint%=TIME
REPEAT
  key$=INKEY$(1)
  IF key$="q" OR key$="Q" quit%=TRUE
  IF key$="r" OR key$="R" THEN
    PROCnew
    debt%=0:last%=TIME
    PROCdraw
  ENDIF
  IF key$="p" OR key$="P" THEN
    paused%=NOT paused%
    debt%=0:last%=TIME
    PROCdraw
  ENDIF
  before%=shot%
  PROCcontrol(key$)
  IF shot% AND NOT before% SOUND 1,-9,176,2
  now%=TIME
  IF NOT paused% debt%+=now%-last%
  last%=now%
  IF debt%>20 debt%=20
  steps%=0:oldscore%=score%:before%=lost%
  WHILE debt%>=2 AND steps%<10
    PROCphysics(0.02)
    debt%-=2:steps%+=1
  ENDWHILE
  IF score%<>oldscore% SOUND 18,-10,112,3
  IF lost% AND NOT before% SOUND 17,-10,30,6
  IF now%-paint%>=5 THEN
    PROCdraw
    paint%=now%
  ENDIF
UNTIL quit%
SOUND OFF
ON
CLS
PRINT "Bugzap signed off."
ENDPROC

DEF PROCsetup
quit%=FALSE:best%=0
beamlength=220
ENDPROC

DEF PROCnew
score%=0:round%=1:shots%=0:hits%=0
launcher=640
movetime=0:direction%=0
lost%=FALSE:paused%=FALSE
PROCround
ENDPROC

DEF PROCround
bugx=180:bugy=810:bugdir%=1
IF round% MOD 2=0 THEN
  bugx=1100:bugdir%=-1
ENDIF
bugspeed=90+round%*15
IF bugspeed>255 bugspeed=255
shot%=FALSE
ENDPROC

DEF PROCcontrol(key$)
LOCAL code%
IF LEN(key$)=0 OR lost% OR paused% ENDPROC
code%=ASC(key$)
IF key$="a" OR key$="A" OR key$="z" OR key$="Z" OR code%=136 THEN
  direction%=-1:movetime=0.18
ENDIF
IF key$="d" OR key$="D" OR key$="x" OR key$="X" OR code%=137 THEN
  direction%=1:movetime=0.18
ENDIF
IF key$=" " OR key$="w" OR key$="W" OR code%=139 PROCfire
ENDPROC

DEF PROCfire
IF lost% OR shot% OR paused% ENDPROC
shot%=TRUE:shots%+=1
boltx=launcher:bolty=156
ENDPROC

DEF FNaccuracy
IF shots%=0 THEN =100
=INT(hits%*100/shots%)

DEF FNbeamHit(oldx,oldy,oldtip)
LOCAL axis%,position,speed,low,high,t0,t1,enter,leave,temp
REM Intersect both swept axes in time: a fast bug cannot slip through a beam.
REM The visible 220-unit beam is also its collision segment, behind its tip.
t0=0:t1=1
FOR axis%=0 TO 1
  IF axis%=0 THEN
    position=boltx-oldx:speed=oldx-bugx:low=-22:high=22
  ELSE
    position=oldtip-oldy:speed=(bolty-oldtip)-(bugy-oldy)
    low=-18:high=beamlength+18
  ENDIF
  IF speed=0 THEN
    IF position<low OR position>high THEN =FALSE
  ELSE
    enter=(low-position)/speed:leave=(high-position)/speed
    IF enter>leave THEN
      temp=enter:enter=leave:leave=temp
    ENDIF
    IF enter>t0 t0=enter
    IF leave<t1 t1=leave
    IF t0>t1 THEN =FALSE
  ENDIF
NEXT
=(t0<=1 AND t1>=0)

DEF PROCphysics(dt)
LOCAL active,oldbolt,oldbugx,oldbugy
IF lost% OR dt<=0 OR paused% ENDPROC
active=dt
IF active>movetime active=movetime
IF active<0 active=0
launcher+=direction%*365*active
IF launcher<90 launcher=90
IF launcher>1190 launcher=1190
movetime-=dt
IF movetime<0 movetime=0
oldbugx=bugx:oldbugy=bugy
bugx+=bugdir%*bugspeed*dt
IF bugx>1140 THEN
  bugx=1140:bugdir%=-1:bugy-=68
ENDIF
IF bugx<140 THEN
  bugx=140:bugdir%=1:bugy-=68
ENDIF
IF shot% THEN
  oldbolt=bolty
  bolty+=620*dt
  IF FNbeamHit(oldbugx,oldbugy,oldbolt) THEN
    score%+=25*round%:hits%+=1
    IF score%>best% best%=score%
    round%+=1
    PROCround
  ELSE
    IF bolty>935 shot%=FALSE
  ENDIF
ENDIF
IF bugy<=190 lost%=TRUE
ENDPROC

DEF PROCdraw
LOCAL tail,leg%
CLS
REM Sparse black playfield, small white craft and a long white beam.
REM Screen positions, bug geometry and movement are original to this example.
GCOL 0,3
LINE launcher-20,122,launcher,148
LINE launcher,148,launcher+20,122
LINE launcher-20,122,launcher+20,122
RECTANGLE FILL launcher-3,146,6,14
IF shot% THEN
  tail=bolty-beamlength
  IF tail<156 tail=156
  LINE boltx,tail,boltx,bolty
ENDIF
MOVE bugx-18,bugy
DRAW bugx-9,bugy+12
DRAW bugx+9,bugy+12
DRAW bugx+18,bugy
DRAW bugx+9,bugy-12
DRAW bugx-9,bugy-12
DRAW bugx-18,bugy
FOR leg%=-1 TO 1 STEP 2
  LINE bugx+leg%*10,bugy+10,bugx+leg%*23,bugy+23
  LINE bugx+leg%*15,bugy-5,bugx+leg%*28,bugy-16
NEXT
CIRCLE FILL bugx-6,bugy+3,2
CIRCLE FILL bugx+6,bugy+3,2
COLOUR 3
PRINT TAB(0,0);"BUGZAP  SCORE ";score%;"  ROUND ";round%
PRINT TAB(0,2);"BEST ";best%;"   HIT RATE ";FNaccuracy;"%"
PRINT TAB(0,29);"Z/X move SPACE fire P pause R restart"
PRINT TAB(0,30);"One beam at a time.             Q quit"
IF lost% THEN
  COLOUR 2
  PRINT TAB(6,24);"FIELD BREACHED - R TO RESTART"
  COLOUR 3
  PRINT TAB(6,26);hits%;" hits from ";shots%;" shots."
ENDIF
IF paused% PRINT TAB(10,14);"PAUSED - P resumes"
ENDPROC
