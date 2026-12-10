REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: illustrative orbit and depth activity.
PROCmain
END

DEF PROCmain
LOCAL key$,last%,now%,elapsed,oldview%
MODE 1
COLOUR 0,0
COLOUR 1,6
COLOUR 2,3
COLOUR 3,7
COLOUR 3
OFF
PROCplanetsInit
PROCplanetsHeading
last%=TIME
REPEAT
now%=TIME
elapsed=1.0*now%-last%:last%=now%
IF elapsed<0 elapsed=elapsed+4294967296
PROCplanetsAdvance(elapsed)
PROCplanetsUpdate(planetTick%)
PROCplanetsDraw
key$=FNplanetsUpper$(INKEY$(5))
oldview%=planetView%
PROCplanetsControl(key$)
IF oldview%<>planetView% PROCplanetsHeading
UNTIL key$="Q"
ON
ENDPROC

DEF PROCplanetsInit
LOCAL i%
DIM planetRadius(4),planetAngle(4),planetSpeed(4),planetX(4),planetY(4),planetDepth(4),planetSize%(4),planetOrder%(4)
planetView%=1:planetTick%=0:planetPaused%=FALSE:planetSpeedScale%=1
planetRadius(0)=0
planetSize%(0)=44
planetX(0)=640
planetY(0)=492
planetDepth(0)=0
FOR i%=1 TO 4
planetRadius(i%)=64+i%*96
planetAngle(i%)=i%*1.55
planetSpeed(i%)=(5-i%)*2*PI/4800
planetSize%(i%)=12+i%*5
NEXT
ENDPROC

DEF PROCplanetsControl(key$)
key$=FNplanetsUpper$(key$)
IF key$="P" OR key$=" " planetPaused%=NOT planetPaused%
IF key$="V" planetView%=1-planetView%
IF key$="R" planetTick%=0
IF key$="+" OR key$="=" planetSpeedScale%+=1
IF key$="-" planetSpeedScale%-=1
IF planetSpeedScale%<1 planetSpeedScale%=1
IF planetSpeedScale%>4 planetSpeedScale%=4
ENDPROC

DEF PROCplanetsAdvance(elapsed)
IF elapsed<=0 OR planetPaused% ENDPROC
planetTick%=(planetTick%+elapsed*planetSpeedScale%) MOD 4800
ENDPROC

DEF PROCorbitPoint(radius,angle)
orbitX=640+radius*COS(angle)
orbitY=492+0.30*radius*SIN(angle)
orbitDepth=-radius*SIN(angle)
ENDPROC

DEF PROCplanetsUpdate(tick%)
LOCAL i%,angle
FOR i%=1 TO 4
angle=planetAngle(i%)+tick%*planetSpeed(i%)
PROCorbitPoint(planetRadius(i%),angle)
planetX(i%)=orbitX
planetY(i%)=orbitY
planetDepth(i%)=orbitDepth
NEXT
PROCplanetOrder
ENDPROC

DEF PROCplanetOrder
LOCAL i%,j%,swap%
FOR i%=0 TO 4
planetOrder%(i%)=i%
NEXT
FOR i%=1 TO 4
FOR j%=0 TO 4-i%
IF planetDepth(planetOrder%(j%))>planetDepth(planetOrder%(j%+1)) swap%=planetOrder%(j%):planetOrder%(j%)=planetOrder%(j%+1):planetOrder%(j%+1)=swap%
NEXT
NEXT
ENDPROC

DEF PROCplanetsHeading
CLS
PRINT TAB(0,0);"PLANETS - orbits and depth"
PRINT TAB(0,2);"Sizes and speeds are illustrative."
IF planetView%=0 THEN
  PRINT TAB(0,3);"ORBIT VIEW: farther bodies drawn first"
ELSE
  PRINT TAB(0,3);"SPHERE VIEW: turning latitude grids"
ENDIF
PRINT TAB(0,29);"V view   P pause   +/- speed   R reset"
PRINT TAB(0,30);"Q quit   Try both ways to show depth."
ENDPROC

DEF PROCplanetsDraw
LOCAL i%,j%,body%,angle,radius
GCOL 0,0
RECTANGLE FILL 80,176,1120,624
COLOUR 3
PRINT TAB(0,27);"Speed ";planetSpeedScale%;"x  ";
IF planetPaused% THEN PRINT "PAUSED "; ELSE PRINT "       ";
IF planetView%=1 THEN
  PROCwireSphere(460,500,216,planetTick%*PI/1200,1)
  PROCwireSphere(874,496,150,-planetTick%*PI/800,3)
  PROCwireSphere(732,320,100,planetTick%*PI/600,2)
  ENDPROC
ENDIF
GCOL 0,1
FOR i%=1 TO 4
radius=planetRadius(i%)
PROCorbitPoint(radius,0)
MOVE orbitX,orbitY
FOR j%=1 TO 32
angle=PI*j%/32
PROCorbitPoint(radius,angle)
DRAW orbitX,orbitY
NEXT
NEXT
FOR i%=0 TO 4
body%=planetOrder%(i%)
IF body%=0 PROCplanetsFrontOrbits
PROCplanetBody(body%)
NEXT
ENDPROC

DEF PROCwirePoint(radius,latitude,longitude)
LOCAL x,y,z
x=radius*COS(latitude)*SIN(longitude)
y=radius*SIN(latitude)
z=radius*COS(latitude)*COS(longitude)
REM A fixed tilt exposes the poles; only the near hemisphere is drawn.
wireX=x
wireY=y*COS(0.32)+z*SIN(0.32)
wireDepth=z*COS(0.32)-y*SIN(0.32)
ENDPROC

DEF PROCwireSphere(cx,cy,radius,phase,colour%)
LOCAL band%,point%,visible%,latitude,longitude
GCOL 0,0
CIRCLE FILL cx,cy,radius+4
GCOL 0,colour%
CIRCLE cx,cy,radius
FOR band%=-2 TO 2
  latitude=band%*PI/6:visible%=FALSE
  FOR point%=0 TO 32
    longitude=point%*PI/16+phase
    PROCwirePoint(radius,latitude,longitude)
    IF wireDepth>=0 THEN
      IF visible% THEN DRAW cx+wireX,cy+wireY ELSE MOVE cx+wireX,cy+wireY
      visible%=TRUE
    ELSE
      visible%=FALSE
    ENDIF
  NEXT
NEXT
FOR band%=0 TO 7
  longitude=band%*PI/4+phase:visible%=FALSE
  FOR point%=0 TO 24
    latitude=-PI/2+point%*PI/24
    PROCwirePoint(radius,latitude,longitude)
    IF wireDepth>=0 THEN
      IF visible% THEN DRAW cx+wireX,cy+wireY ELSE MOVE cx+wireX,cy+wireY
      visible%=TRUE
    ELSE
      visible%=FALSE
    ENDIF
  NEXT
NEXT
ENDPROC

DEF PROCplanetsFrontOrbits
LOCAL i%,j%,radius
GCOL 0,1
FOR i%=1 TO 4
radius=planetRadius(i%)
PROCorbitPoint(radius,PI)
MOVE orbitX,orbitY
FOR j%=1 TO 32
PROCorbitPoint(radius,PI+PI*j%/32)
DRAW orbitX,orbitY
NEXT
NEXT
ENDPROC

DEF PROCplanetBody(body%)
LOCAL colour%,size%
colour%=3
IF body% MOD 2=1 colour%=2
IF body%=0 colour%=2
size%=planetSize%(body%)
GCOL 0,0
CIRCLE FILL planetX(body%),planetY(body%),size%+4
GCOL 0,colour%
CIRCLE FILL planetX(body%),planetY(body%),size%
IF body%=0 ENDPROC
GCOL 0,0
CIRCLE FILL planetX(body%)+size%*0.35,planetY(body%)+size%*0.15,size%*0.55
GCOL 0,3
MOVE planetX(body%)-size%/2,planetY(body%)-size%/2
DRAW planetX(body%)-size%/2+8,planetY(body%)-size%/2
ENDPROC

DEF FNplanetsUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
