REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: Mars Courier, a continuous landing and takeoff game.
PROCmain
END

DEF PROCmain
LOCAL key$,now%,last%,debt%,steps%,paint%,before%
MODE 1
OFF
COLOUR 0,0,0,0
COLOUR 1,210,48,32
COLOUR 2,255,224,64
COLOUR 3,240,240,224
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
  IF NOT paused% THEN
    IF key$="n" OR key$="N" THEN
      PROCtakeoff
      debt%=0:last%=TIME
    ENDIF
    PROCcontrol(key$)
  ENDIF
  now%=TIME
  IF NOT paused% debt%+=now%-last%
  last%=now%
  IF debt%>20 debt%=20
  steps%=0
  before%=status%
  WHILE debt%>=2 AND steps%<10
    PROCphysics(0.02)
    debt%-=2:steps%+=1
  ENDWHILE
  IF status%<>before% THEN
    IF status%=1 OR status%=3 THEN
      SOUND 17,-10,101,4
    ELSE
      SOUND 17,-10,28,6
    ENDIF
  ENDIF
  IF now%-paint%>=5 THEN
    PROCdraw
    paint%=now%
  ENDIF
UNTIL quit%
SOUND OFF
ON
CLS
PRINT "Mars courier signed off."
ENDPROC

DEF PROCsetup
DIM tx(10),ty(10)
tx()=0,120,220,410,535,670,805,1020,1120,1200,1280
ty()=255,305,170,170,340,285,225,225,335,290,365
quit%=FALSE
mindistance=300
ENDPROC

DEF PROCnew
score%=0:landing%=1:deliveries%=0
lastlandx=-10000:targetpad%=1:landpad%=0
paused%=FALSE:award%=0
PROCdescent
ENDPROC

DEF PROCdescent
REM Initial descent is also a convenient standalone physics fixture.
x=315:y=820:vx=0:vy=-8
IF landing% MOD 2=0 x=912
angle=0:fuel=100:thrusttime=0
status%=0:burning%=FALSE
ENDPROC

DEF PROCtakeoff
IF paused% OR (status%<>1 AND status%<>3) ENDPROC
REM A new flight starts on the pad, with the fuel and position just earned.
IF status%=1 landing%+=1
status%=0:angle=0:vx=0:vy=28
thrusttime=0.55:burning%=FALSE
y=FNground(x)+22
ENDPROC

DEF PROCcontrol(key$)
LOCAL code%
IF LEN(key$)=0 OR status%<>0 OR paused% ENDPROC
code%=ASC(key$)
IF key$="a" OR key$="A" OR key$="y" OR key$="Y" OR code%=136 angle-=7
IF key$="d" OR key$="D" OR key$="x" OR key$="X" OR code%=137 angle+=7
IF angle< -65 angle=-65
IF angle>65 angle=65
IF key$="w" OR key$="W" OR key$=" " OR code%=139 thrusttime=0.20
ENDPROC

DEF FNground(gx)
LOCAL i%,f
IF gx<=0 THEN =ty(0)
IF gx>=1280 THEN =ty(10)
i%=0
WHILE gx>tx(i%+1)
  i%+=1
ENDWHILE
f=(gx-tx(i%))/(tx(i%+1)-tx(i%))
=ty(i%)+(ty(i%+1)-ty(i%))*f

DEF FNpad(gx)
IF gx>=220 AND gx<=410 THEN =1
IF gx>=805 AND gx<=1020 THEN =2
=0

DEF FNreward(down,side,tilt)
LOCAL points%
REM Gentle landings earn more. These constants are our own game design.
points%=INT(5000-100*SQR(down*down+side*side)+0.5)
IF points%<0 points%=0
=points%

DEF PROCtouchdown(pad%)
landpad%=pad%:award%=0
status%=3
REM Returning to the launch site is safe but cannot manufacture points/fuel.
IF pad%=targetpad% AND ABS(x-lastlandx)>=mindistance THEN
  status%=1:deliveries%+=1
  award%=FNreward(vy,vx,angle)
  score%+=award%
  fuel+=30
  IF fuel>100 fuel=100
  lastlandx=x:targetpad%=3-pad%
ENDIF
angle=0:vx=0:vy=0:thrusttime=0:burning%=FALSE
y=FNground(x)+16
ENDPROC

DEF PROCphysics(dt)
LOCAL oldx,oldy,active,theta,fx1,fy1,fx2,fy2,travel,n%,i%,f,cx,cy,pad1%,pad2%,hit%
IF status%<>0 OR dt<=0 OR paused% ENDPROC
oldx=x:oldy=y
active=0
IF thrusttime>0 AND fuel>0 THEN
  active=dt
  IF active>thrusttime active=thrusttime
  IF active>fuel/10 active=fuel/10
ENDIF
thrusttime-=dt
IF thrusttime<0 thrusttime=0
fuel-=active*10
IF fuel<0.000001 fuel=0
burning%=(active>0)
theta=angle*PI/180
vx+=72*SIN(theta)*active
vy+=72*COS(theta)*active-24*dt
x+=vx*dt:y+=vy*dt
REM Feet rotate with the hull; samples follow the complete swept segment.
fx1=-10*COS(theta)-16*SIN(theta)
fy1=10*SIN(theta)-16*COS(theta)
fx2=10*COS(theta)-16*SIN(theta)
fy2=-10*SIN(theta)-16*COS(theta)
travel=ABS(x-oldx)+ABS(y-oldy)
n%=INT(travel)+1
hit%=FALSE
FOR i%=0 TO n%
  IF NOT hit% THEN
    f=i%/n%
    cx=oldx+(x-oldx)*f:cy=oldy+(y-oldy)*f
    IF cx+fx1<0 OR cx+fx2>1280 OR cy>940 THEN
      status%=2:hit%=TRUE
      x=cx:y=cy
    ELSE
      IF cy+fy1<=FNground(cx+fx1) OR cy+fy2<=FNground(cx+fx2) THEN
        x=cx:y=cy
        pad1%=FNpad(cx+fx1):pad2%=FNpad(cx+fx2)
        status%=2
        IF pad1%<>0 AND pad1%=pad2% AND ABS(angle)<=10 AND ABS(vx)<=22 AND vy> -50 AND vy<=0 THEN
          PROCtouchdown(pad1%)
        ENDIF
        hit%=TRUE
      ENDIF
    ENDIF
  ENDIF
NEXT
ENDPROC

DEF PROCdraw
LOCAL i%,theta,ax,ay,bx,by,cx,cy,dx,dy,left%,width%,height%
CLS
REM Filled red land, black sky and a small yellow craft match observed motifs.
REM The terrain vertices, hull, physics and all screen text are newly authored.
GCOL 0,1
FOR i%=0 TO 9
  MOVE tx(i%),0
  MOVE tx(i%),ty(i%)
  PLOT 85,tx(i%+1),0
  MOVE tx(i%),ty(i%)
  MOVE tx(i%+1),ty(i%+1)
  PLOT 85,tx(i%+1),0
NEXT
FOR i%=1 TO 2
  IF i%=1 THEN
    left%=220:width%=190:height%=170
  ELSE
    left%=805:width%=215:height%=225
  ENDIF
  GCOL 0,3
  IF i%=targetpad% GCOL 0,2
  RECTANGLE FILL left%,height%-6,width%,6
  LINE left%,height%,left%,height%+30
  LINE left%+width%,height%,left%+width%,height%+30
NEXT
theta=angle*PI/180
ax=x+18*SIN(theta):ay=y+18*COS(theta)
bx=x-12*COS(theta)-8*SIN(theta):by=y+12*SIN(theta)-8*COS(theta)
cx=x+12*COS(theta)-8*SIN(theta):cy=y-12*SIN(theta)-8*COS(theta)
GCOL 0,2
MOVE ax,ay:MOVE bx,by:PLOT 85,cx,cy
dx=x-10*COS(theta)-16*SIN(theta):dy=y+10*SIN(theta)-16*COS(theta)
LINE bx,by,dx,dy
LINE dx-5,dy,dx+5,dy
dx=x+10*COS(theta)-16*SIN(theta):dy=y-10*SIN(theta)-16*COS(theta)
LINE cx,cy,dx,dy
LINE dx-5,dy,dx+5,dy
IF burning% AND status%=0 AND NOT paused% THEN
  GCOL 0,3
  MOVE bx,by:DRAW x-33*SIN(theta),y-33*COS(theta):DRAW cx,cy
ENDIF
IF status%=2 THEN
  GCOL 0,2
  CIRCLE x,y,29
  LINE x-38,y-24,x+38,y+24
  LINE x-38,y+24,x+38,y-24
ENDIF
REM Keep telemetry above the sky and instructions on a solid black footer.
GCOL 0,0
RECTANGLE FILL 0,0,1280,128
RECTANGLE FILL 0,944,1280,80
COLOUR 2
PRINT TAB(0,0);"MARSLANDER  SCORE ";score%;"  TRIP ";landing%
COLOUR 3
PRINT TAB(0,1);"FUEL ";INT(fuel);"  SIDE ";INT(ABS(vx));"/22 DOWN ";INT(-vy);"/50"
PRINT TAB(0,28);"Y/X tilt SPACE thrust P pause R/Q"
IF status%=0 PRINT TAB(0,30);"Yellow pad. Tilt within 10 degrees."
IF status%=1 PRINT TAB(0,30);"Landed +";award%;". N: next yellow pad"
IF status%=2 PRINT TAB(0,30);"Hard impact. R: restart   Q: quit"
IF status%=3 PRINT TAB(0,30);"Safe return. N: fly to yellow pad"
IF paused% PRINT TAB(12,14);"PAUSED - P resumes"
ENDPROC
