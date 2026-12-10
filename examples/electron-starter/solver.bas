REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: edit a maze and watch a search.
PROCmain
END

DEF PROCmain
LOCAL key$
MODE 1
PROCmazePalette
PROCmazeInit
mazeQuit%=0
REPEAT
  PROCmazeDraw(mazeCursorX%,mazeCursorY%)
  key$=INKEY$(3)
  PROCmazeKey(key$)
  IF NOT mazeQuit% PROCmazeTick
UNTIL mazeQuit%
ENDPROC

DEF PROCmazePalette
OFF
COLOUR 0,13,20,34
COLOUR 1,59,160,157
COLOUR 2,248,194,88
COLOUR 3,231,236,230
COLOUR 3
ENDPROC

DEF PROCmazeKey(key$)
LOCAL code%
IF key$="" ENDPROC
code%=ASC(key$)
IF code%>=97 AND code%<=122 key$=CHR$(code%-32)
IF key$="Q" THEN mazeQuit%=-1:ENDPROC
IF key$="P" THEN
  IF mazeSearch%<>0 THEN PROCmazeSearchStart ELSE mazePaused%=NOT mazePaused%
  ENDPROC
ENDIF
IF key$="N" THEN
  IF mazeSearch%<>0 PROCmazeSearchStart
  mazePaused%=-1:PROCmazeSearchStep
  ENDPROC
ENDIF
IF key$="X" THEN PROCmazeForget:ENDPROC
IF key$="R" OR key$="1" THEN PROCmazeInit:ENDPROC
IF key$="C" OR key$="2" THEN PROCmazeClear:ENDPROC
IF key$="3" THEN PROCmazeGates:ENDPROC
IF key$="W" OR code%=139 THEN IF mazeCursorY%<9 mazeCursorY%+=1
IF key$="S" OR code%=138 THEN IF mazeCursorY%>1 mazeCursorY%-=1
IF key$="A" OR code%=136 THEN IF mazeCursorX%>1 mazeCursorX%-=1
IF key$="D" OR code%=137 THEN IF mazeCursorX%<15 mazeCursorX%+=1
IF key$=" " THEN
  IF NOT FNmazeEndpoint(mazeCursorX%,mazeCursorY%) THEN
    maze%(mazeCursorX%,mazeCursorY%)=1-maze%(mazeCursorX%,mazeCursorY%)
    PROCmazeForget
  ENDIF
ENDIF
IF key$="B" THEN
  IF mazeCursorX%<>mazeEndX% OR mazeCursorY%<>mazeEndY% THEN
    mazeStartX%=mazeCursorX%:mazeStartY%=mazeCursorY%
    maze%(mazeCursorX%,mazeCursorY%)=0:PROCmazeForget
  ENDIF
ENDIF
IF key$="E" THEN
  IF mazeCursorX%<>mazeStartX% OR mazeCursorY%<>mazeStartY% THEN
    mazeEndX%=mazeCursorX%:mazeEndY%=mazeCursorY%
    maze%(mazeCursorX%,mazeCursorY%)=0:PROCmazeForget
  ENDIF
ENDIF
ENDPROC

DEF PROCmazeTick
IF mazeSearch%=0 AND NOT mazePaused% PROCmazeSearchStep
ENDPROC

DEF PROCmazeAllocate
PRIVATE mazeAllocated%
IF NOT mazeAllocated% THEN
  DIM maze%(16,10),mazeSeen%(16,10),mazePath%(16,10),mazeParent%(16,10)
  DIM mazeQueueX%(186),mazeQueueY%(186)
  mazeAllocated%=TRUE
ENDIF
ENDPROC

DEF PROCmazeClear
LOCAL x%,y%
PROCmazeAllocate
FOR y%=0 TO 10
FOR x%=0 TO 16
maze%(x%,y%)=0
IF x%=0 OR x%=16 OR y%=0 OR y%=10 THEN maze%(x%,y%)=1
NEXT
NEXT
mazeStartX%=1:mazeStartY%=1:mazeEndX%=15:mazeEndY%=9
mazeCursorX%=1:mazeCursorY%=1:mazePreset%=2
PROCmazeForget
ENDPROC

DEF PROCmazeInit
LOCAL x%,y%,gap%
PROCmazeClear
mazePreset%=1
FOR y%=2 TO 8 STEP 2
gap%=1
IF y% MOD 4=2 THEN gap%=15
FOR x%=1 TO 15
IF x%<>gap% THEN maze%(x%,y%)=1
NEXT
NEXT
ENDPROC

DEF PROCmazeGates
LOCAL x%,y%
PROCmazeClear
mazePreset%=3
FOR x%=4 TO 12 STEP 4
  FOR y%=1 TO 9
    maze%(x%,y%)=1
  NEXT
  maze%(x%,2)=0:maze%(x%,8)=0
NEXT
ENDPROC

DEF PROCmazeForget
LOCAL x%,y%
FOR y%=0 TO 10
FOR x%=0 TO 16
mazeSeen%(x%,y%)=0:mazePath%(x%,y%)=0:mazeParent%(x%,y%)=-1
NEXT
NEXT
mazeHead%=0:mazeTail%=0:mazeVisited%=0:mazeSearch%=-1:mazeLength%=0
mazePaused%=0:mazeCurrentX%=-1:mazeCurrentY%=-1
ENDPROC

DEF FNmazeEndpoint(x%,y%)
=((x%=mazeStartX% AND y%=mazeStartY%) OR (x%=mazeEndX% AND y%=mazeEndY%))

DEF PROCmazeSearchStart
PROCmazeForget
mazeSearch%=2
IF mazeStartX%<0 OR mazeStartX%>16 OR mazeStartY%<0 OR mazeStartY%>10 THEN ENDPROC
IF mazeEndX%<0 OR mazeEndX%>16 OR mazeEndY%<0 OR mazeEndY%>10 THEN ENDPROC
IF maze%(mazeStartX%,mazeStartY%) OR maze%(mazeEndX%,mazeEndY%) THEN ENDPROC
mazeQueueX%(0)=mazeStartX%:mazeQueueY%(0)=mazeStartY%
mazeSeen%(mazeStartX%,mazeStartY%)=1:mazeTail%=1:mazeSearch%=0
ENDPROC

DEF PROCmazeSearchStep
LOCAL x%,y%,nextX%,nextY%,direction%
IF mazeSearch%<>0 THEN ENDPROC
IF mazeHead%>=mazeTail% THEN mazeSearch%=2:ENDPROC
x%=mazeQueueX%(mazeHead%):y%=mazeQueueY%(mazeHead%)
mazeHead%+=1:mazeVisited%+=1
mazeSeen%(x%,y%)=2:mazeCurrentX%=x%:mazeCurrentY%=y%
IF x%=mazeEndX% AND y%=mazeEndY% THEN
mazeSearch%=1
PROCmazeTrace
ENDPROC
ENDIF
FOR direction%=0 TO 3
nextX%=x%:nextY%=y%
IF direction%=0 THEN nextX%+=1
IF direction%=1 THEN nextY%+=1
IF direction%=2 THEN nextX%-=1
IF direction%=3 THEN nextY%-=1
IF nextX%>=0 AND nextX%<=16 AND nextY%>=0 AND nextY%<=10 THEN
IF maze%(nextX%,nextY%)=0 AND mazeSeen%(nextX%,nextY%)=0 THEN
IF mazeTail%<187 THEN
mazeSeen%(nextX%,nextY%)=1
mazeParent%(nextX%,nextY%)=y%*17+x%
mazeQueueX%(mazeTail%)=nextX%:mazeQueueY%(mazeTail%)=nextY%
mazeTail%+=1
ENDIF
ENDIF
ENDIF
NEXT
IF mazeHead%>=mazeTail% THEN mazeSearch%=2
ENDPROC

DEF PROCmazeTrace
LOCAL x%,y%,previous%
x%=mazeEndX%:y%=mazeEndY%:mazeLength%=0
REPEAT
mazePath%(x%,y%)=1:mazeLength%+=1
previous%=mazeParent%(x%,y%)
IF previous%>=0 THEN x%=previous% MOD 17:y%=previous% DIV 17
UNTIL previous%<0 OR mazeLength%>=187
ENDPROC

DEF PROCmazeDraw(cursorX%,cursorY%)
LOCAL x%,y%,screenX%,screenY%
CLS
COLOUR 2:PRINT TAB(0,0);"S O L V E R      see how a search works"
COLOUR 3
IF mazePreset%=1 PRINT TAB(0,1);"1 Long corridor - follow every turn"
IF mazePreset%=2 PRINT TAB(0,1);"2 Open field - watch the wave spread"
IF mazePreset%=3 PRINT TAB(0,1);"3 Gates - compare competing routes"
PRINT TAB(0,2);"WASD/arrows move  SPACE wall  B/E ends"
PRINT TAB(0,3);"P run/pause  N step  X stop  1/2/3 maze"
FOR y%=0 TO 10
  FOR x%=0 TO 16
    screenX%=96+x%*64:screenY%=192+y%*64
    IF maze%(x%,y%) THEN
      GCOL 0,3:RECTANGLE FILL screenX%+2,screenY%+2,60,60
    ELSE
      GCOL 0,1:RECTANGLE screenX%+2,screenY%+2,60,60
      IF mazeSeen%(x%,y%)=2 THEN
        GCOL 0,1:RECTANGLE FILL screenX%+18,screenY%+18,28,28
      ENDIF
      IF mazeSeen%(x%,y%)=1 THEN
        GCOL 0,2:CIRCLE FILL screenX%+32,screenY%+32,8
      ENDIF
      IF mazePath%(x%,y%) THEN
        GCOL 0,2:RECTANGLE FILL screenX%+10,screenY%+10,44,44
      ENDIF
    ENDIF
    IF FNmazeEndpoint(x%,y%) THEN
      GCOL 0,0:RECTANGLE FILL screenX%+16,screenY%+12,32,40
      GCOL 0,3:MOVE screenX%+16,screenY%+48:VDU 5
      IF x%=mazeStartX% AND y%=mazeStartY% THEN PRINT "S"; ELSE PRINT "E";
      VDU 4
    ENDIF
  NEXT
NEXT
IF mazeSearch%=0 AND mazeCurrentX%>=0 THEN
  GCOL 0,3
  CIRCLE 128+mazeCurrentX%*64,224+mazeCurrentY%*64,22
ENDIF
GCOL 0,2
screenX%=96+cursorX%*64:screenY%=192+cursorY%*64
RECTANGLE screenX%+4,screenY%+4,56,56
COLOUR 3
IF mazeSearch%=-1 PRINT TAB(0,27);"READY: P run, or N one cell at a time."
IF mazeSearch%=0 THEN
  IF mazePaused% THEN PRINT TAB(0,27);"PAUSED: N next cell. P resumes." ELSE PRINT TAB(0,27);"SEARCHING: shortest route in layers"
ENDIF
IF mazeSearch%=1 PRINT TAB(0,27);"FOUND: shortest route = ";mazeLength%-1;" steps."
IF mazeSearch%=2 PRINT TAB(0,27);"NO ROUTE: edit a wall and try again."
PRINT TAB(0,28);"Explored ";mazeVisited%;"   Frontier ";mazeTail%-mazeHead%
COLOUR 2:PRINT TAB(0,29);". Frontier   ";
COLOUR 1:PRINT "[] Explored   ";
COLOUR 2:PRINT "Route"
COLOUR 3:PRINT TAB(0,30);"C clear   R reset   S/E ends   Q quit"
ENDPROC
