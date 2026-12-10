REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: illustrative orbit and depth activity.
PROCmain
END

DEF PROCmain
LOCAL key$,last%,now%,elapsed,redraw%
MODE 9
COLOUR 0,8,14,30
COLOUR 1,82,215,246
COLOUR 2,255,196,76
COLOUR 3,229,237,255
COLOUR 4,102,127,177
COLOUR 5,180,153,250
COLOUR 128:COLOUR 3
OFF
PROCplanetsInit
PROCplanetsHeading
last%=TIME:redraw%=TRUE
REPEAT
  IF redraw% THEN
    PROCplanetsUpdate(planetTick%)
    PROCplanetsDraw
  ENDIF
  key$=FNplanetsUpper$(INKEY$(5))
  now%=TIME
  elapsed=1.0*now%-last%:last%=now%
  IF elapsed<0 elapsed+=4294967296
  IF key$="" PROCplanetsAdvance(elapsed)
  PROCplanetsControl(key$)
  IF key$="V" PROCplanetsHeading
  redraw%=(key$<>"" OR NOT planetPaused%)
UNTIL key$="Q"
ON
ENDPROC

DEF PROCplanetsInit
LOCAL i%
DIM planetRadius(4),planetAngle(4),planetSpeed(4),planetX(4),planetY(4),planetDepth(4),planetSize%(4),planetOrder%(4)
planetView%=1:planetTick%=0:planetPaused%=FALSE:planetSpeedScale%=1
planetTilt%=15:planetGuide%=TRUE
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
LOCAL code%
IF LEN(key$)<>1 ENDPROC
key$=FNplanetsUpper$(key$):code%=ASC(key$)
IF code%=136 planetTick%=(planetTick%+4750) MOD 4800:planetPaused%=TRUE
IF code%=137 planetTick%=(planetTick%+50) MOD 4800:planetPaused%=TRUE
IF planetView%=1 THEN
  IF code%=138 AND planetTilt%>0 planetTilt%-=5
  IF code%=139 AND planetTilt%<40 planetTilt%+=5
  IF key$="G" planetGuide%=NOT planetGuide%
  IF key$="1" planetTick%=0:planetPaused%=TRUE
  IF key$="2" planetTick%=600:planetPaused%=TRUE
ENDIF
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
PROCmoonUpdate(tick%)
ENDPROC

DEF PROCmoonUpdate(tick%)
LOCAL phase,distance
phase=(tick% MOD 1200)*PI/600
planetSin=SIN(planetTilt%*PI/180):planetCos=COS(planetTilt%*PI/180)
REM Orthographic projection. A tilted circular orbit looks like an ellipse.
moonX=640+344*SIN(phase)
moonY=492-344*planetSin*COS(phase)
moonDepth=344*planetCos*COS(phase)
distance=SQR((moonX-640)^2+(moonY-492)^2)
moonHidden%=(moonDepth<0 AND distance+72<=220)
moonLabel$="Far side"
IF moonDepth>=0 moonLabel$="Near side"
IF distance<292 THEN
  IF moonDepth>=0 THEN moonLabel$="In front" ELSE moonLabel$="Partly hidden"
ENDIF
IF moonHidden% moonLabel$="Hidden behind"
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
COLOUR 1
PRINT TAB(0,0);"PLANETS"
COLOUR 3
IF planetView%=0 THEN
  PRINT TAB(10,0);"ORBIT VIEW"
  PRINT TAB(0,2);"Which planet passes behind the star?"
  PRINT TAB(0,3);"Near objects cover more distant ones."
  PRINT TAB(0,27);"Illustration only. Sizes vary freely."
ELSE
  PRINT TAB(10,0);"MOON"
  PRINT TAB(0,2);"1 near pass    2 far pass    G path"
  PRINT TAB(0,3);"Up/down tilt   Try both passes at 40."
ENDIF
PRINT TAB(0,29);"Left/right step  P pause/run  +/- speed"
PRINT TAB(0,30);"V view     R reset time      Q quit"
ENDPROC

DEF PROCplanetStars
LOCAL i%,x%,y%
FOR i%=1 TO 124
  x%=24+(i%*557+i%*i%*19) MOD 1232
  y%=196+(i%*277+i%*i%*31) MOD 624
  GCOL 0,4
  IF i% MOD 7=0 GCOL 0,3
  PLOT 69,x%,y%
  IF i% MOD 17=0 THEN
    LINE x%-5,y%,x%+5,y%
    LINE x%,y%-5,x%,y%+5
  ENDIF
NEXT
ENDPROC

DEF PROCmoonPath(near%)
LOCAL i%,phase,x%,y%
GCOL 0,4
FOR i%=-24 TO 24 STEP 2
  phase=i%*PI/48
  IF NOT near% phase+=PI
  x%=640+344*SIN(phase)
  y%=492-344*planetSin*COS(phase)
  CIRCLE FILL x%,y%,2
NEXT
ENDPROC

DEF PROCmoonScene
LOCAL path$
path$="off"
IF planetGuide% path$="on"
COLOUR 3
PRINT TAB(0,27);SPC(39)
PRINT TAB(0,27);"Tilt ";planetTilt%;" deg";TAB(15,27);"Path ";path$;TAB(26,27);"Not to scale"
COLOUR 2
PRINT TAB(25,0);SPC(14)
PRINT TAB(25,0);moonLabel$
REM Paint the distant sphere, rear path and any far moon before the planet.
PROCwireSphere(898,594,148,-planetTick%*PI/800,5)
IF planetGuide% PROCmoonPath(FALSE)
IF moonDepth<0 AND NOT moonHidden% PROCwireSphere(moonX,moonY,72,planetTick%*PI/300,2)
PROCwireSphere(640,492,220,planetTick%*PI/1200,1)
IF planetGuide% PROCmoonPath(TRUE)
IF moonDepth>=0 PROCwireSphere(moonX,moonY,72,planetTick%*PI/300,2)
ENDPROC

DEF PROCplanetsDraw
LOCAL i%,j%,body%,angle,radius
GCOL 0,0
RECTANGLE FILL 0,172,1279,660
PROCplanetStars
COLOUR 3
PRINT TAB(0,5);"Speed ";planetSpeedScale%;"x   ";
IF planetPaused% THEN PRINT "PAUSED   "; ELSE PRINT "RUNNING  ";
PRINT TAB(22,5);"Time ";planetTick%/100;" s    "
IF planetView%=1 PROCmoonScene:ENDPROC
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
PROCwireProject(radius,latitude,longitude,COS(0.32),SIN(0.32))
ENDPROC

DEF PROCwireProject(radius,latitude,longitude,ct,st)
LOCAL x,y,z
x=radius*COS(latitude)*SIN(longitude)
y=radius*SIN(latitude)
z=radius*COS(latitude)*COS(longitude)
REM Rotate about the horizontal axis and retain depth for clipping.
wireX=x
wireY=y*ct+z*st
wireDepth=z*ct-y*st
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
    PROCwireProject(radius,latitude,longitude,planetCos,-planetSin)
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
    PROCwireProject(radius,latitude,longitude,planetCos,-planetSin)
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
