REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a two-key kaleidoscope and symmetry workshop.
PROCmain
END

DEF PROCmain
LOCAL key$,seed%
MODE 9
OFF
COLOUR 0,10,15,27
COLOUR 7,233,239,245
COLOUR 8,87,220,204
COLOUR 9,255,201,85
COLOUR 128:COLOUR 7
seed%=RND(-1-ABS(TIME MOD 1000000))
PROCpatternNew
REPEAT
  key$=FNpatternUpper$(INKEY$(3))
  IF key$<>"" PROCpatternKey(key$)
  IF NOT patternPaused% AND patternGroups%<160 PROCpatternAdvance(4)
UNTIL key$="Q"
ON
ENDPROC

DEF PROCpatternInit
patternPalette%=RND(4)
patternFamily%=RND(3)
patternOuter=280+RND(56)
patternTurn%=2+RND(11)
patternPhase=RND(1)*2*PI
patternRipple%=3+RND(9)
patternMirror%=TRUE:patternPaused%=FALSE:patternFull%=FALSE
patternDigit$="":patternPair$=""
patternGroups%=0:patternBatches%=0
ENDPROC

DEF PROCpatternNew
PROCpatternInit
PROCpatternScreen
ENDPROC

DEF PROCpatternPair(pair$)
LOCAL oldPalette%,full%
oldPalette%=patternPalette%:full%=patternFull%
PROCpatternInit
REM The two keys nudge a new random design. The same pair can vary.
patternPair$=pair$:patternFamily%=4:patternFull%=full%
patternTurn%+=VAL(LEFT$(pair$,1))
patternRipple%+=VAL(RIGHT$(pair$,1))
IF patternPalette%=oldPalette% patternPalette%=1+oldPalette% MOD 4
ENDPROC

DEF PROCpatternControl(key$)
LOCAL code%,seed%
patternRefresh%=FALSE:patternStepOnce%=FALSE
IF LEN(key$)<>1 ENDPROC
key$=FNpatternUpper$(key$):code%=ASC(key$)
IF code%>=48 AND code%<=57 THEN
  IF patternDigit$="" THEN
    patternDigit$=key$
  ELSE
    PROCpatternPair(patternDigit$+key$)
    patternRefresh%=TRUE
  ENDIF
  ENDPROC
ENDIF
IF code%=8 OR code%=127 OR key$="X" patternDigit$="":ENDPROC
IF key$="N" OR key$="R" THEN
  IF key$="R" seed%=RND(-1-ABS(TIME MOD 1000000))
  PROCpatternInit
  patternRefresh%=TRUE
  ENDPROC
ENDIF
IF key$="P" AND patternGroups%<160 patternPaused%=NOT patternPaused%
IF code%=13 OR (key$=" " AND patternGroups%=160) OR (key$="P" AND patternGroups%=160) THEN
  patternGroups%=0:patternBatches%=0:patternPaused%=FALSE:patternRefresh%=TRUE
ENDIF
IF key$=" " patternPaused%=TRUE:patternStepOnce%=TRUE
IF key$="V" patternFull%=NOT patternFull%:patternRefresh%=TRUE
IF key$="M" patternMirror%=NOT patternMirror%:patternRefresh%=TRUE
IF key$="C" patternPalette%=1+patternPalette% MOD 4:patternRefresh%=TRUE
IF code%>=136 AND code%<=139 THEN
  IF code%=136 AND patternTurn%>1 patternTurn%-=1
  IF code%=137 AND patternTurn%<30 patternTurn%+=1
  IF code%=138 AND patternRipple%>1 patternRipple%-=1
  IF code%=139 AND patternRipple%<30 patternRipple%+=1
  patternRefresh%=TRUE
ENDIF
ENDPROC

DEF PROCpatternKey(key$)
PROCpatternControl(key$)
IF patternRefresh% THEN
  PROCpatternScreen
ELSE
  PROCpatternStatus
ENDIF
IF patternStepOnce% PROCpatternAdvance(1)
ENDPROC

DEF PROCpatternColours
CASE patternPalette% OF
  WHEN 1
    patternColours$="Reef"
    COLOUR 1,61,123,237:COLOUR 2,26,218,223:COLOUR 3,70,231,167
    COLOUR 4,255,218,83:COLOUR 5,255,125,91:COLOUR 6,238,84,129
  WHEN 2
    patternColours$="Frost"
    COLOUR 1,81,86,211:COLOUR 2,74,135,246:COLOUR 3,90,198,251
    COLOUR 4,160,249,241:COLOUR 5,83,219,183:COLOUR 6,21,171,183
  WHEN 3
    patternColours$="Bloom"
    COLOUR 1,163,98,235:COLOUR 2,251,141,220:COLOUR 3,253,103,165
    COLOUR 4,255,173,119:COLOUR 5,254,229,105:COLOUR 6,146,213,136
  WHEN 4
    patternColours$="Ember"
    COLOUR 1,208,54,110:COLOUR 2,246,76,78:COLOUR 3,255,135,48
    COLOUR 4,255,187,73:COLOUR 5,253,239,131:COLOUR 6,249,156,156
ENDCASE
ENDPROC

DEF PROCpatternScreen
LOCAL i%,parameter$
PROCpatternColours
CLS
patternLeft%=24:patternBase%=176:patternWidth%=1230:patternHeight%=662
IF patternFull% THEN
  patternLeft%=0:patternBase%=0:patternWidth%=1278:patternHeight%=1022
ELSE
  COLOUR 8
  PRINT TAB(0,0);"PATTERNS"
  COLOUR 7
  PRINT TAB(33,0);"Q quit"
  parameter$="turn"
  IF patternFamily%=4 parameter$="spread"
  PRINT TAB(0,2);FNpatternUpper$(LEFT$(parameter$,1));MID$(parameter$,2);" ";patternTurn%;"   Ripple ";patternRipple%;
  IF patternMirror% THEN PRINT TAB(23,2);"8 lines / group" ELSE PRINT TAB(23,2);"4 lines / group"
  PRINT TAB(0,4);patternColours$
  FOR i%=1 TO 6
    GCOL 0,i%:RECTANGLE FILL 192+(i%-1)*52,874,44,14
  NEXT
  PRINT TAB(0,27);"Left/right ";parameter$;TAB(21,27);"Up/down ripple"
  PRINT TAB(0,28);"M mirror   C colours   Return replay"
  PRINT TAB(0,29);"P pause   Space step   V full screen"
  PRINT TAB(0,30);"N radial   R reseed   X cancel digit"
ENDIF
REM Repaint exactly the same groups after editing a paused drawing.
IF patternGroups%>0 THEN
  FOR i%=0 TO patternGroups%-1
    PROCpatternGroup(i%)
  NEXT
ENDIF
PROCpatternStatus
ENDPROC

DEF PROCpatternStatus
LOCAL message$,state$
IF patternFull% ENDPROC
message$="Fans: type 2 digits"
IF patternPair$<>"" message$="Fans "+patternPair$+"   Next: __"
IF patternDigit$<>"" message$="Second digit: "+patternDigit$+"_"
COLOUR 9
PRINT TAB(11,0);message$;SPC(21-LEN(message$))
state$="Drawing"
IF patternPaused% state$="Paused"
IF patternGroups%=160 state$="Complete"
COLOUR 8
PRINT TAB(18,4);SPC(21)
PRINT TAB(18,4);state$;"  ";patternGroups%;"/160"
COLOUR 7
ENDPROC

DEF PROCpatternPoint(radius,angle)
patternX=radius*COS(angle)
patternY=radius*SIN(angle)
ENDPROC

DEF PROCpatternMirror(x,y,turn%,reflection%)
IF reflection% x=-x
turn%=turn% MOD 4
IF turn%=0 mirrorX=x:mirrorY=y
IF turn%=1 mirrorX=-y:mirrorY=x
IF turn%=2 mirrorX=-x:mirrorY=-y
IF turn%=3 mirrorX=y:mirrorY=-x
ENDPROC

DEF PROCpatternEnds(group%)
LOCAL angle,wave,radius,tip,twist
angle=patternPhase+group%*patternTurn%*PI/180
wave=group%*patternRipple%*PI/180
radius=72+(patternOuter-72)*(1+SIN(wave))/2
tip=patternOuter:twist=patternTurn%*PI/60
IF patternFamily%=2 THEN
  tip=patternOuter*(0.8+0.2*COS(wave))
  twist=PI/3+SIN(wave)/2
ENDIF
IF patternFamily%=3 THEN
  radius=patternOuter*(0.65+0.32*COS(wave))
  tip=patternOuter*(0.65-0.32*COS(wave))
  twist=0.7*SIN(wave)
ENDIF
PROCpatternPoint(radius,angle)
patternX1=patternX:patternY1=patternY
PROCpatternPoint(tip,angle+twist)
patternX2=patternX:patternY2=patternY
ENDPROC

DEF PROCpatternRay(x1,y1,x2,y2,reflection%)
IF reflection% x1=1-x1:x2=1-x2
MOVE patternLeft%+patternWidth%*x1,patternBase%+patternHeight%*y1
DRAW patternLeft%+patternWidth%*x2,patternBase%+patternHeight%*y2
ENDPROC

DEF PROCpatternFans(group%)
LOCAL t,u,offset,reflection%
REM Two even sweeps and two rippling sweeps. The second pair of origins
REM moves along the outer edges as the learner adjusts the spread.
t=group%/159
u=t+0.3*t*(1-t)*SIN(patternPhase+t*PI*patternRipple%/2)
offset=patternTurn%/130
FOR reflection%=0 TO -patternMirror%
  GCOL 0,1+(group% DIV 12) MOD 6
  PROCpatternRay(0,0,0.15+0.85*t,1,reflection%)
  PROCpatternRay(0,0,1,0.18+0.82*t,reflection%)
  GCOL 0,1+(2+group% DIV 4) MOD 6
  PROCpatternRay(offset,0,0.25+0.75*u,1,reflection%)
  PROCpatternRay(0,offset,1,0.25+0.75*u,reflection%)
NEXT
ENDPROC

DEF PROCpatternGroup(group%)
LOCAL turn%,reflection%,startX,startY,scale,cy
IF patternFamily%=4 PROCpatternFans(group%):ENDPROC
scale=1:cy=496
IF patternFull% scale=1.5:cy=512
PROCpatternEnds(group%)
GCOL 0,1+(group% DIV 8) MOD 6
FOR reflection%=0 TO -patternMirror%
  FOR turn%=0 TO 3
    PROCpatternMirror(patternX1,patternY1,turn%,reflection%)
    startX=640+scale*mirrorX:startY=cy+scale*mirrorY
    PROCpatternMirror(patternX2,patternY2,turn%,reflection%)
    MOVE startX,startY
    DRAW 640+scale*mirrorX,cy+scale*mirrorY
  NEXT
NEXT
ENDPROC

DEF PROCpatternAdvance(count%)
LOCAL i%
IF count%<1 OR patternGroups%>=160 ENDPROC
IF count%>16 count%=16
IF count%>160-patternGroups% count%=160-patternGroups%
FOR i%=1 TO count%
  PROCpatternGroup(patternGroups%)
  patternGroups%+=1
NEXT
patternBatches%=(patternGroups%+15) DIV 16
PROCpatternStatus
ENDPROC

DEF PROCpatternBatch
PROCpatternAdvance(16)
ENDPROC

DEF FNpatternUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
