REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: Fivefold, a 19 by 19 cell-based Gomoku game.
PROCmain
END

DEF PROCmain
LOCAL key$,code%,refresh%,flashtime%
MODE 1
OFF
COLOUR 0,12,16,30
COLOUR 1,50,175,95
COLOUR 2,245,80,80
COLOUR 3,240,240,225
PROCsetup
PROCchooseFirst
IF quit% THEN ON:ENDPROC
PROCnew
PROCdraw
flashtime%=TIME
REPEAT
  key$=INKEY$(1)
  refresh%=FALSE
  IF LEN(key$)>0 THEN
    code%=ASC(key$)
    IF key$="q" OR key$="Q" quit%=TRUE
    IF key$="r" OR key$="R" THEN
      PROCnew
      refresh%=TRUE
    ENDIF
    IF key$="f" OR key$="F" THEN
      PROCchooseFirst
      IF NOT quit% PROCnew
      refresh%=TRUE
    ENDIF
    IF state%<>0 AND key$=" " THEN
      PROCnew:refresh%=TRUE:key$="":code%=0
    ENDIF
    IF state%=0 AND turn%=1 THEN
      IF key$="a" OR key$="A" OR code%=136 cursorx%-=1
      IF key$="d" OR key$="D" OR code%=137 cursorx%+=1
      IF key$="w" OR key$="W" OR code%=139 cursory%-=1
      IF key$="s" OR key$="S" OR code%=138 cursory%+=1
      IF cursorx%<0 cursorx%=0
      IF cursorx%>=size% cursorx%=size%-1
      IF cursory%<0 cursory%=0
      IF cursory%>=size% cursory%=size%-1
      message$=""
      IF key$=" " OR code%=13 THEN
        PROCplace(cursorx%,cursory%,1)
        IF accepted% THEN
          SOUND 1,-9,140,2
        ELSE
          message$="That cell is occupied. Choose another."
          SOUND 1,-7,44,2
        ENDIF
      ENDIF
      refresh%=TRUE
    ENDIF
  ENDIF
  IF state%>0 AND state%<3 AND TIME-flashtime%>=25 THEN
    flash%=1-flash%:flashtime%=TIME:refresh%=TRUE
  ENDIF
  IF refresh% PROCdraw
  IF state%=0 AND turn%=2 AND NOT quit% THEN
    PROCdraw
    PROCcomputer
    SOUND 1,-9,116,2
    PROCdraw
  ENDIF
UNTIL quit%
ON
CLS
PRINT "Fivefold board closed."
ENDPROC

DEF PROCchooseFirst
LOCAL key$
CLS
COLOUR 1
PRINT TAB(12,2);"F I V E F O L D"
COLOUR 3
PRINT TAB(3,5);"Make five counters in a straight line."
PRINT TAB(3,7);"Horizontal, vertical or diagonal."
PRINT TAB(3,8);"Longer lines count too."
PRINT TAB(3,11);"19 by 19 cells. You use red counters."
PRINT TAB(3,14);"Y / 1 / SPACE: you play first"
PRINT TAB(3,16);"N / 2: computer plays first"
PRINT TAB(3,20);"WASD / arrows move the square cursor."
PRINT TAB(3,21);"SPACE / RETURN places your counter."
PRINT TAB(3,24);"R rematch   F choose first   Q quit"
REPEAT
  key$=INKEY$(5)
  IF key$="q" OR key$="Q" THEN quit%=TRUE:ENDPROC
UNTIL key$="1" OR key$="2" OR key$="y" OR key$="Y" OR key$="n" OR key$="N" OR key$=" " OR key$=CHR$(13)
first%=1
IF key$="2" OR key$="n" OR key$="N" first%=2
ENDPROC

DEF PROCsetup
size%=19
DIM board%(18,18),dx%(3),dy%(3)
dx%()=1,0,1,1
dy%()=0,1,1,-1
quit%=FALSE:first%=1
ENDPROC

DEF PROCnew
LOCAL x%,y%
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    board%(x%,y%)=0
  NEXT
NEXT
cursorx%=size% DIV 2:cursory%=size% DIV 2
moves%=0:turn%=first%:state%=0:accepted%=FALSE
winlen%=0:flash%=1:message$=""
lastx%=-1:lasty%=-1
ENDPROC

DEF FNinside(x%,y%)
=(x%>=0 AND x%<size% AND y%>=0 AND y%<size%)

DEF PROCplace(x%,y%,who%)
accepted%=FALSE
IF state%<>0 OR who%<>turn% ENDPROC
IF NOT FNinside(x%,y%) ENDPROC
IF board%(x%,y%)<>0 ENDPROC
board%(x%,y%)=who%
moves%+=1:accepted%=TRUE
lastx%=x%:lasty%=y%
IF FNwin(x%,y%,who%) THEN
  state%=who%
  PROCwinningLine(x%,y%,who%)
ENDIF
IF state%=0 AND moves%=size%*size% state%=3
IF state%=0 turn%=3-who%
ENDPROC

DEF PROCstart(who%)
IF who%<1 OR who%>2 ENDPROC
first%=who%
PROCnew
ENDPROC

DEF PROCwinningLine(x%,y%,who%)
LOCAL axis%,left%,right%
winlen%=0
FOR axis%=0 TO 3
  left%=FNcount(x%,y%,-dx%(axis%),-dy%(axis%),who%)
  right%=FNcount(x%,y%,dx%(axis%),dy%(axis%),who%)
  IF left%+right%+1>=5 THEN
    winx%=x%-left%*dx%(axis%):winy%=y%-left%*dy%(axis%)
    windx%=dx%(axis%):windy%=dy%(axis%)
    winlen%=left%+right%+1
    ENDPROC
  ENDIF
NEXT
ENDPROC

DEF FNcount(x%,y%,sx%,sy%,who%)
LOCAL n%,nx%,ny%
n%=0:nx%=x%+sx%:ny%=y%+sy%
WHILE FNinside(nx%,ny%)
  IF board%(nx%,ny%)<>who% THEN =n%
  n%+=1:nx%+=sx%:ny%+=sy%
ENDWHILE
=n%

DEF FNwin(x%,y%,who%)
LOCAL axis%,n%
IF NOT FNinside(x%,y%) THEN =FALSE
IF who%<1 OR who%>2 THEN =FALSE
IF board%(x%,y%)<>who% THEN =FALSE
FOR axis%=0 TO 3
  n%=1+FNcount(x%,y%,dx%(axis%),dy%(axis%),who%)+FNcount(x%,y%,-dx%(axis%),-dy%(axis%),who%)
  IF n%>=5 THEN =TRUE
NEXT
=FALSE

DEF FNwouldwin(x%,y%,who%)
LOCAL axis%,n%
FOR axis%=0 TO 3
  n%=1+FNcount(x%,y%,dx%(axis%),dy%(axis%),who%)+FNcount(x%,y%,-dx%(axis%),-dy%(axis%),who%)
  IF n%>=5 THEN =TRUE
NEXT
=FALSE

DEF PROCcomputer
LOCAL x%,y%,chosenx%,choseny%,best%,value%
IF state%<>0 OR turn%<>2 ENDPROC
IF moves%=0 THEN PROCplace(size% DIV 2,size% DIV 2,2):ENDPROC
REM Winning moves outrank every defensive or positional consideration.
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    IF board%(x%,y%)=0 THEN
      IF FNwouldwin(x%,y%,2) THEN
        PROCplace(x%,y%,2)
        ENDPROC
      ENDIF
    ENDIF
  NEXT
NEXT
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    IF board%(x%,y%)=0 THEN
      IF FNwouldwin(x%,y%,1) THEN
        PROCplace(x%,y%,2)
        ENDPROC
      ENDIF
    ENDIF
  NEXT
NEXT
best%=-1:chosenx%=-1:choseny%=-1
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    IF board%(x%,y%)=0 THEN
      IF FNnear(x%,y%) OR moves%=0 THEN
        value%=FNvalue(x%,y%,2)*6+FNvalue(x%,y%,1)*5+50-ABS(size% DIV 2-x%)-ABS(size% DIV 2-y%)
        IF value%>best% THEN
          best%=value%:chosenx%=x%:choseny%=y%
        ENDIF
      ENDIF
    ENDIF
  NEXT
NEXT
REM A finite fallback also handles externally prepared or nearly full boards.
IF chosenx%<0 THEN
  FOR y%=0 TO size%-1
    FOR x%=0 TO size%-1
      IF board%(x%,y%)=0 AND chosenx%<0 THEN
        chosenx%=x%:choseny%=y%
      ENDIF
    NEXT
  NEXT
ENDIF
IF chosenx%>=0 THEN
  PROCplace(chosenx%,choseny%,2)
ELSE
  state%=3
ENDIF
ENDPROC

DEF FNnear(x%,y%)
LOCAL ox%,oy%,nx%,ny%
FOR oy%=-2 TO 2
  FOR ox%=-2 TO 2
    nx%=x%+ox%:ny%=y%+oy%
    IF FNinside(nx%,ny%) THEN
      IF board%(nx%,ny%)<>0 THEN =TRUE
    ENDIF
  NEXT
NEXT
=FALSE

DEF FNopen(x%,y%)
IF NOT FNinside(x%,y%) THEN =0
IF board%(x%,y%)=0 THEN =1
=0

DEF FNvalue(x%,y%,who%)
LOCAL axis%,left%,right%,length%,open%,total%,weight%,sx%,sy%
total%=0
FOR axis%=0 TO 3
  sx%=dx%(axis%):sy%=dy%(axis%)
  left%=FNcount(x%,y%,-sx%,-sy%,who%)
  right%=FNcount(x%,y%,sx%,sy%,who%)
  length%=1+left%+right%
  open%=FNopen(x%-(left%+1)*sx%,y%-(left%+1)*sy%)+FNopen(x%+(right%+1)*sx%,y%+(right%+1)*sy%)
  weight%=0
  IF open%>0 THEN
    CASE length% OF
      WHEN 1:weight%=1
      WHEN 2:weight%=12
      WHEN 3:weight%=95
      WHEN 4:weight%=900
      OTHERWISE:weight%=9000
    ENDCASE
    IF open%=2 weight%*=3
  ENDIF
  total%+=weight%
NEXT
=total%

DEF FNboardX(x%)
=298+x%*36+18

DEF FNboardY(y%)
=848-y%*36-18

DEF PROCdraw
LOCAL x%,y%,gx%,gy%,i%,ink%
CLS
GCOL 0,1
FOR x%=0 TO size%
  gx%=298+x%*36
  LINE gx%,164,gx%,848
NEXT
FOR y%=0 TO size%
  gy%=848-y%*36
  LINE 298,gy%,982,gy%
NEXT
REM Twenty lines enclose nineteen cells. Counters occupy cell centres.
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    IF board%(x%,y%)<>0 THEN
      ink%=board%(x%,y%)+1
      GCOL 0,ink%
      CIRCLE FILL FNboardX(x%),FNboardY(y%),12
    ENDIF
  NEXT
NEXT
IF lastx%>=0 THEN
  GCOL 0,0
  CIRCLE FILL FNboardX(lastx%),FNboardY(lasty%),4
ENDIF
IF winlen%>0 AND flash% THEN
  GCOL 0,3
  FOR i%=0 TO winlen%-1
    CIRCLE FNboardX(winx%+i%*windx%),FNboardY(winy%+i%*windy%),16
  NEXT
ENDIF
IF state%=0 AND turn%=1 THEN
  GCOL 0,3
  RECTANGLE FNboardX(cursorx%)-16,FNboardY(cursory%)-16,32,32
ENDIF
REM Labels are drawn in graphics coordinates to match every cell precisely.
GCOL 0,3
VDU 5
FOR x%=0 TO size%-1
  MOVE FNboardX(x%)-14,883
  PRINT CHR$(65+x%);
NEXT
FOR y%=0 TO size%-1
  MOVE 222,FNboardY(y%)+16
  PRINT RIGHT$(" "+STR$(y%+1),2);
NEXT
VDU 4
COLOUR 1
PRINT TAB(12,0);"F I V E F O L D"
COLOUR 3
PRINT TAB(3,2);"You: red  Computer: white  Five wins"
PRINT TAB(7,3);"CELL ";CHR$(65+cursorx%);cursory%+1;"    MOVES ";moves%
PRINT TAB(1,28);"WASD/arrows move SPACE/RETURN place"
PRINT TAB(3,30);"R rematch  F choose first  Q quit"
CASE state% OF
  WHEN 0:
    IF turn%=1 PRINT TAB(3,27);"Your move. Find a line of five."
    IF turn%=2 PRINT TAB(5,27);"Computer is considering a move..."
    IF message$<>"" PRINT TAB(1,27);message$
  WHEN 1:COLOUR 2:PRINT TAB(5,27);"YOU WIN! SPACE: play again"
  WHEN 2:PRINT TAB(5,27);"Computer wins. SPACE: rematch"
  WHEN 3:PRINT TAB(5,27);"Full board. SPACE: rematch"
ENDCASE
ENDPROC
