REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: Fivefold, a 19 by 19 cell-based Gomoku game.
PROCmain
END

DEF PROCmain
LOCAL key$,code%,refresh%,flashtime%
MODE 1
OFF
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
      PROCfiveMove(key$)
      message$=""
      IF key$="h" OR key$="H" PROChint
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
    IF key$="u" OR key$="U" THEN
      PROCtakeBack:refresh%=TRUE
    ENDIF
    IF key$="c" OR key$="C" THEN
      palette%=(palette%+1) MOD 3:refresh%=TRUE
    ENDIF
  ENDIF
  IF state%>0 AND state%<3 AND TIME-flashtime%>=25 THEN
    flash%=1-flash%:flashtime%=TIME:refresh%=TRUE
  ENDIF
  IF refresh% PROCdraw
  IF state%=0 AND turn%=2 AND NOT quit% THEN
    PROCcomputer
    SOUND 1,-9,116,2
    PROCdraw
  ENDIF
UNTIL quit%
ON
CLS
PRINT "Fivefold board closed."
ENDPROC

DEF PROCfiveMove(key$)
LOCAL code%
IF LEN(key$)<>1 OR state%<>0 OR turn%<>1 ENDPROC
code%=ASC(key$)
IF key$="a" OR key$="A" OR key$="z" OR key$="Z" OR code%=136 cursorx%-=1
IF key$="d" OR key$="D" OR key$="x" OR key$="X" OR code%=137 cursorx%+=1
IF key$="w" OR key$="W" OR key$=":" OR code%=139 cursory%-=1
IF key$="s" OR key$="S" OR key$="/" OR code%=138 cursory%+=1
IF cursorx%<0 cursorx%=0
IF cursorx%>=size% cursorx%=size%-1
IF cursory%<0 cursory%=0
IF cursory%>=size% cursory%=size%-1
ENDPROC

DEF PROCfivePalette
CASE palette% OF
  WHEN 0
    COLOUR 0,12,16,30
    COLOUR 1,50,175,95
    COLOUR 2,255,105,105
    COLOUR 3,240,240,225
    paletteName$="Classic":humanInk$="red":cpuInk$="white"
  WHEN 1
    COLOUR 0,0,0,0
    COLOUR 1,143,166,192
    COLOUR 2,255,200,62
    COLOUR 3,98,240,255
    paletteName$="Night":humanInk$="gold":cpuInk$="cyan"
  WHEN 2
    COLOUR 0,255,251,228
    COLOUR 1,78,91,102
    COLOUR 2,0,65,173
    COLOUR 3,30,22,16
    paletteName$="Paper":humanInk$="blue":cpuInk$="black"
ENDCASE
COLOUR 128:COLOUR 3
ENDPROC

DEF PROCfiveCounter(x%,y%,who%)
GCOL 0,who%+1
CIRCLE FILL x%,y%,12
IF who%=2 THEN
  GCOL 0,0
  CIRCLE FILL x%,y%,6
ENDIF
ENDPROC

DEF PROCfiveLegend(row%)
COLOUR 2
PRINT TAB(3,row%);"You ";humanInk$;" dot"
COLOUR 3
PRINT TAB(21,row%);"CPU ";cpuInk$;" ring"
PROCfiveCounter(56,1008-row%*32,1)
PROCfiveCounter(632,1008-row%*32,2)
ENDPROC

DEF PROCfiveOptions
PROCfivePalette
CLS
COLOUR 1
PRINT TAB(12,2);"F I V E F O L D"
COLOUR 3
PRINT TAB(2,5);"Make five in a row on a 19 x 19 grid."
PRINT TAB(2,6);"Horizontal, vertical or diagonal."
PRINT TAB(2,7);"Longer lines count too."
PROCfiveLegend(10)
PRINT TAB(2,12);"C colours   ";paletteName$;"   (press to cycle)"
COLOUR 1
PRINT TAB(2,15);"WHO GOES FIRST?"
COLOUR 3
PRINT TAB(2,17);"Y / 1 / Space   You"
PRINT TAB(2,18);"N / 2           Computer"
PRINT TAB(2,21);"Move with arrows or WASD."
PRINT TAB(2,22);"Z left   X right   : up   / down"
PRINT TAB(2,24);"Space or Return places a counter."
PRINT TAB(2,25);"U takes back your move and the reply."
PRINT TAB(2,26);"H suggests a move and explains it."
PRINT TAB(2,28);"R rematch   F choose first   Q quit"
ENDPROC

DEF PROCchooseFirst
LOCAL key$
PROCfiveOptions
REPEAT
  key$=INKEY$(5)
  IF key$="q" OR key$="Q" THEN quit%=TRUE:ENDPROC
  IF key$="C" OR key$="c" THEN
    palette%=(palette%+1) MOD 3
    PROCfiveOptions
  ENDIF
UNTIL key$="1" OR key$="2" OR key$="y" OR key$="Y" OR key$="n" OR key$="N" OR key$=" " OR key$=CHR$(13)
first%=1
IF key$="2" OR key$="n" OR key$="N" first%=2
ENDPROC

DEF PROCsetup
size%=19:palette%=0
DIM board%(18,18),dx%(3),dy%(3),historyX%(360),historyY%(360)
DIM results%(3)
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
moves%=0:recorded%=0:turn%=first%:state%=0:accepted%=FALSE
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
historyX%(recorded%)=x%:historyY%(recorded%)=y%:recorded%+=1
moves%+=1:accepted%=TRUE
lastx%=x%:lasty%=y%
IF FNwin(x%,y%,who%) THEN
  state%=who%
  PROCwinningLine(x%,y%,who%)
ENDIF
IF state%=0 AND moves%=size%*size% state%=3
IF state%=0 turn%=3-who%
IF state%<>0 results%(state%)+=1
ENDPROC

DEF PROCtakeBack
LOCAL target%
accepted%=FALSE
target%=recorded%-1
REM A computer opening has no human move before it. Leave it in place.
IF target%>=0 THEN
  IF board%(historyX%(target%),historyY%(target%))=2 target%-=1
ENDIF
IF target%<0 THEN
  message$="No move of yours to take back."
  ENDPROC
ENDIF
cursorx%=historyX%(target%):cursory%=historyY%(target%)
IF state%<>0 results%(state%)-=1
WHILE recorded%>target%
  recorded%-=1:moves%-=1
  board%(historyX%(recorded%),historyY%(recorded%))=0
ENDWHILE
lastx%=-1:lasty%=-1
IF recorded%>0 THEN
  lastx%=historyX%(recorded%-1):lasty%=historyY%(recorded%-1)
ENDIF
state%=0:winlen%=0:flash%=1:turn%=1
message$="Move taken back. Try another cell."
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
IF state%<>0 OR turn%<>2 ENDPROC
PROCchoose(2)
IF chosenx%<0 THEN state%=3:ENDPROC
PROCplace(chosenx%,choseny%,2)
message$="CPU: "+reason$
ENDPROC

DEF PROChint
IF state%<>0 OR turn%<>1 ENDPROC
PROCchoose(1)
IF chosenx%<0 ENDPROC
cursorx%=chosenx%:cursory%=choseny%
message$="Hint: "+reason$
ENDPROC

DEF PROCchoose(who%)
LOCAL x%,y%,best%,value%,attack%,defence%,blockx%,blocky%
IF moves%=0 THEN
  chosenx%=size% DIV 2:choseny%=size% DIV 2
  reason$="Control the centre."
  ENDPROC
ENDIF
REM A hint uses the same priorities as the opponent without placing a stone.
blockx%=-1:blocky%=-1
best%=-1:chosenx%=-1:choseny%=-1
FOR y%=0 TO size%-1
  FOR x%=0 TO size%-1
    IF board%(x%,y%)=0 THEN
      IF FNnear(x%,y%) THEN
        IF FNwouldwin(x%,y%,who%) THEN
          chosenx%=x%:choseny%=y%:reason$="Complete five."
          ENDPROC
        ENDIF
        IF blockx%<0 THEN
          IF FNwouldwin(x%,y%,3-who%) THEN
            blockx%=x%:blocky%=y%
          ELSE
            attack%=FNvalue(x%,y%,who%):defence%=FNvalue(x%,y%,3-who%)
            value%=attack%*6+defence%*5+50-ABS(size% DIV 2-x%)-ABS(size% DIV 2-y%)
            IF value%>best% THEN
              best%=value%:chosenx%=x%:choseny%=y%
              reason$="Build an open line."
              IF defence%>attack% reason$="Break up a line."
              IF defence%>=100000 reason$="Prevent a threat."
              IF attack%>=100000 reason$="Threaten five next turn."
              IF defence%>=1000000 reason$="Stop a double threat."
              IF attack%>=1000000 reason$="Make two winning threats."
            ENDIF
          ENDIF
        ENDIF
      ENDIF
    ENDIF
  NEXT
NEXT
IF blockx%>=0 THEN
  chosenx%=blockx%:choseny%=blocky%:reason$="Block an immediate win."
ENDIF
REM A finite fallback also handles externally prepared boards.
IF chosenx%<0 THEN
  FOR y%=0 TO size%-1
    FOR x%=0 TO size%-1
      IF board%(x%,y%)=0 AND chosenx%<0 THEN
        chosenx%=x%:choseny%=y%:reason$="Start a new line."
      ENDIF
    NEXT
  NEXT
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
LOCAL axis%,left%,right%,length%,open%,total%,weight%,sx%,sy%,threats%,side%,gx%,gy%,offset%
total%=0:threats%=0
FOR axis%=0 TO 3
  sx%=dx%(axis%):sy%=dy%(axis%)
  left%=FNcount(x%,y%,-sx%,-sy%,who%)
  right%=FNcount(x%,y%,sx%,sy%,who%)
  length%=1+left%+right%
  REM A distinct winning reply is the first gap on either side of this run,
  REM even if the rest of the five lies beyond the gap. Count each cell once.
  open%=0
  FOR side%=-1 TO 1 STEP 2
    IF side%<0 THEN offset%=-left%-1 ELSE offset%=right%+1
    gx%=x%+offset%*sx%:gy%=y%+offset%*sy%
    IF FNopen(gx%,gy%) THEN
      open%+=1
      IF length%+FNcount(gx%,gy%,side%*sx%,side%*sy%,who%)>=4 threats%+=1
    ENDIF
  NEXT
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
IF threats%>=2 THEN =total%+1000000
IF threats%=1 THEN =total%+100000
=total%

DEF FNboardX(x%)
=298+x%*36+18

DEF FNboardY(y%)
=848-y%*36-18

DEF PROCdraw
LOCAL x%,y%,gx%,gy%,i%,last$
PROCfivePalette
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
      PROCfiveCounter(FNboardX(x%),FNboardY(y%),board%(x%,y%))
    ENDIF
  NEXT
NEXT
last$="--"
IF lastx%>=0 THEN
  last$=CHR$(65+lastx%)+STR$(lasty%+1)
  gx%=FNboardX(lastx%):gy%=FNboardY(lasty%)
  GCOL 0,2
  LINE gx%-12,gy%-16,gx%+12,gy%-16
  LINE gx%-12,gy%+16,gx%+12,gy%+16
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
PRINT TAB(4,1);"Wins: you ";results%(1);"  CPU ";results%(2);"  Draws ";results%(3)
PROCfiveLegend(2)
PRINT TAB(2,3);"Cell ";CHR$(65+cursorx%);cursory%+1;TAB(15,3);"Moves ";moves%;TAB(28,3);"Last ";last$
PRINT TAB(1,28);"Arrows WASD ZX:/ move   Space places"
PRINT TAB(1,29);"H hint  U undo  C colours  ";paletteName$
PRINT TAB(1,30);"R rematch     F choose first   Q quit"
CASE state% OF
  WHEN 0:
    IF turn%=1 AND message$="" PRINT TAB(3,27);"Your move. Find a line of five."
    IF turn%=2 PRINT TAB(5,27);"Computer is considering a move..."
    IF message$<>"" PRINT TAB(1,27);message$
  WHEN 1:COLOUR 2:PRINT TAB(5,27);"YOU WIN! SPACE: play again"
  WHEN 2:PRINT TAB(5,27);"Computer wins. SPACE: rematch"
  WHEN 3:PRINT TAB(5,27);"Full board. SPACE: rematch"
ENDCASE
ENDPROC
