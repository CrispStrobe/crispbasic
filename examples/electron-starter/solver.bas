REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: edit a maze, walk it and compare routes.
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
  REPEAT
    key$=INKEY$(3)
  UNTIL key$<>"" OR (mazeSearch%=0 AND NOT mazePaused%)
  PROCmazeKey(key$)
  IF NOT mazeQuit% PROCmazeTick
UNTIL mazeQuit%
ON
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
PROCmazeAllocate
code%=ASC(key$)
IF code%>=97 AND code%<=122 key$=CHR$(code%-32)
IF key$="Q" THEN mazeQuit%=-1:ENDPROC
IF key$="T" THEN
  mazeWalking%=NOT mazeWalking%
  PROCmazeForget
  IF mazeWalking% AND NOT walkReady% PROCwalkReset
  ENDPROC
ENDIF
IF mazeWalking% THEN
  IF key$="P" OR key$="N" THEN
    mazeWalking%=FALSE
  ELSE
    PROCwalkKey(key$)
    ENDPROC
  ENDIF
ENDIF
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
    walkReady%=FALSE:PROCmazeForget
  ENDIF
ENDIF
IF key$="B" THEN
  IF mazeCursorX%<>mazeEndX% OR mazeCursorY%<>mazeEndY% THEN
    mazeStartX%=mazeCursorX%:mazeStartY%=mazeCursorY%
    maze%(mazeCursorX%,mazeCursorY%)=0:walkReady%=FALSE:PROCmazeForget
  ENDIF
ENDIF
IF key$="E" THEN
  IF mazeCursorX%<>mazeStartX% OR mazeCursorY%<>mazeStartY% THEN
    mazeEndX%=mazeCursorX%:mazeEndY%=mazeCursorY%
    maze%(mazeCursorX%,mazeCursorY%)=0:walkReady%=FALSE:PROCmazeForget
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
  DIM mazeQueueX%(186),mazeQueueY%(186),walkPaint%(16,10),walkHistory%(511)
  mazeWalking%=FALSE:walkReady%=FALSE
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
mazeWalking%=FALSE:walkReady%=FALSE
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
PROCmazeSearchFrom(mazeStartX%,mazeStartY%)
ENDPROC

DEF PROCmazeSearchFrom(fromX%,fromY%)
PROCmazeForget
mazeSearch%=2
IF fromX%<0 OR fromX%>16 OR fromY%<0 OR fromY%>10 THEN ENDPROC
IF mazeEndX%<0 OR mazeEndX%>16 OR mazeEndY%<0 OR mazeEndY%>10 THEN ENDPROC
IF maze%(fromX%,fromY%) OR maze%(mazeEndX%,mazeEndY%) THEN ENDPROC
mazeQueueX%(0)=fromX%:mazeQueueY%(0)=fromY%
mazeSeen%(fromX%,fromY%)=1:mazeTail%=1:mazeSearch%=0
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

DEF PROCwalkReset
LOCAL x%,y%
FOR y%=0 TO 10
  FOR x%=0 TO 16
    walkPaint%(x%,y%)=0
  NEXT
NEXT
walkX%=mazeStartX%:walkY%=mazeStartY%:walkHeading%=0
walkSteps%=0:walkCount%=0:walkTop%=0:walkReady%=TRUE:walkAction$="START"
walkPaint%(walkX%,walkY%)=1
PROCwalkRoute
walkBest%=walkDistance%
walkNotice$="Reach E. Turns cost no steps."
IF walkBest%<0 walkNotice$="No route. T returns to the editor."
ENDPROC

DEF FNwalkWon
=(walkX%=mazeEndX% AND walkY%=mazeEndY%)

DEF FNwalkFace$(heading%)
IF heading%=0 THEN ="North"
IF heading%=1 THEN ="East"
IF heading%=2 THEN ="South"
="West"

DEF PROCwalkRoute
LOCAL cell%,before%,x%,y%
REM Reuse the animated search from the current cell. Only disclose one move.
PROCmazeSearchFrom(walkX%,walkY%)
WHILE mazeSearch%=0
  PROCmazeSearchStep
ENDWHILE
walkDistance%=-1:walkHint%=-1
IF mazeSearch%=1 THEN
  walkDistance%=mazeLength%-1
  IF walkDistance%>0 THEN
    cell%=mazeEndY%*17+mazeEndX%
    REPEAT
      before%=cell%
      cell%=mazeParent%(cell% MOD 17,cell% DIV 17)
    UNTIL cell%=walkY%*17+walkX%
    x%=before% MOD 17:y%=before% DIV 17
    IF y%>walkY% walkHint%=0
    IF x%>walkX% walkHint%=1
    IF y%<walkY% walkHint%=2
    IF x%<walkX% walkHint%=3
  ENDIF
ENDIF
PROCmazeForget
ENDPROC

DEF PROCwalkHint
LOCAL action$
PROCwalkRoute
IF walkHint%<0 THEN walkNotice$="No route. T returns to the editor.":ENDPROC
CASE (walkHint%-walkHeading%+4) MOD 4 OF
  WHEN 0:action$="Move ahead"
  WHEN 1:action$="Turn right, then move"
  WHEN 2:action$="Turn around, then move"
  WHEN 3:action$="Turn left, then move"
ENDCASE
walkNotice$="Hint  "+action$+" "+FNwalkFace$(walkHint%)
ENDPROC

DEF PROCwalkRemember
REM Pack cell and heading into one entry. Keep the most recent 512 actions.
walkHistory%(walkTop%)=(walkY%*17+walkX%)*4+walkHeading%
walkTop%=(walkTop%+1) MOD 512
IF walkCount%<512 walkCount%+=1
ENDPROC

DEF PROCwalkUndo
LOCAL previous%,cell%
IF walkCount%=0 THEN walkNotice$="No earlier action to undo.":ENDPROC
walkTop%=(walkTop%+511) MOD 512:walkCount%-=1
previous%=walkHistory%(walkTop%):cell%=previous% DIV 4
IF cell%<>walkY%*17+walkX% THEN
  walkPaint%(walkX%,walkY%)-=1:walkSteps%-=1
ENDIF
walkX%=cell% MOD 17:walkY%=cell% DIV 17:walkHeading%=previous% MOD 4
walkAction$="UNDO":walkNotice$="One action undone."
ENDPROC

DEF PROCwalkAhead
walkAheadX%=walkX%:walkAheadY%=walkY%
CASE walkHeading% OF
  WHEN 0:walkAheadY%+=1
  WHEN 1:walkAheadX%+=1
  WHEN 2:walkAheadY%-=1
  WHEN 3:walkAheadX%-=1
ENDCASE
walkAhead$="open"
IF maze%(walkAheadX%,walkAheadY%) walkAhead$="wall"
IF walkAheadX%=mazeEndX% AND walkAheadY%=mazeEndY% walkAhead$="exit"
ENDPROC

DEF PROCwalkKey(key$)
LOCAL turn%,code%
IF key$="R" THEN PROCwalkReset:ENDPROC
IF key$="U" THEN PROCwalkUndo:ENDPROC
IF FNwalkWon ENDPROC
IF key$="H" THEN PROCwalkHint:ENDPROC
code%=ASC(key$):turn%=0
IF key$="A" OR code%=136 turn%=3
IF key$="D" OR code%=137 turn%=1
IF key$="S" OR code%=138 turn%=2
IF turn%<>0 THEN
  PROCwalkRemember
  IF turn%=3 THEN walkAction$="L 90" ELSE walkAction$="R "+STR$(turn%*90)
  walkHeading%=(walkHeading%+turn%) MOD 4
  walkNotice$="Facing "+FNwalkFace$(walkHeading%)+"."
  ENDPROC
ENDIF
IF key$<>"W" AND key$<>" " AND code%<>139 ENDPROC
PROCwalkAhead
IF walkAhead$="wall" THEN walkNotice$="Wall ahead. Turn or ask for a hint.":ENDPROC
PROCwalkRemember
walkAction$="F 1"
walkX%=walkAheadX%:walkY%=walkAheadY%:walkSteps%+=1
walkPaint%(walkX%,walkY%)+=1
walkNotice$="The dots show your trail from S."
IF FNwalkWon THEN
  walkNotice$="Finished! Extra steps "+STR$(walkSteps%-walkBest%)
  IF walkSteps%=walkBest% walkNotice$="Finished! A shortest route."
ENDIF
ENDPROC

DEF PROCwalkDraw
LOCAL x%,y%,dx%,dy%
x%=128+walkX%*64:y%=224+walkY%*64
dx%=0:dy%=0
IF walkHeading%=0 dy%=1
IF walkHeading%=1 dx%=1
IF walkHeading%=2 dy%=-1
IF walkHeading%=3 dx%=-1
GCOL 0,2
CIRCLE FILL x%,y%,18
CIRCLE FILL x%-16,y%-16,5:CIRCLE FILL x%-16,y%+16,5
CIRCLE FILL x%+16,y%-16,5:CIRCLE FILL x%+16,y%+16,5
GCOL 0,3
CIRCLE FILL x%+dx%*23,y%+dy%*23,7
GCOL 0,0
IF FNmazeEndpoint(walkX%,walkY%) THEN
  MOVE x%-16,y%+16:VDU 5
  IF FNwalkWon THEN PRINT "E"; ELSE PRINT "S";
  VDU 4
ELSE
  CIRCLE x%,y%,11
ENDIF
COLOUR 2
PRINT TAB(0,27);walkNotice$
COLOUR 3
PRINT TAB(0,28);"H hint   U undo   R restart   Q quit"
PRINT TAB(0,29);"T edit   P watch search   N step search"
PROCwalkAhead
COLOUR 1
PRINT TAB(0,30);"Ahead ";walkAhead$;TAB(17,30);"Last action ";walkAction$
ENDPROC

DEF PROCmazeDraw(cursorX%,cursorY%)
LOCAL x%,y%,screenX%,screenY%
CLS
IF mazeWalking% THEN
  COLOUR 2
  PRINT TAB(0,0);"TURTLE   X ";walkX%;"  Y ";walkY%;"   Facing ";FNwalkFace$(walkHeading%)
  COLOUR 3
  PRINT TAB(0,1);"Steps ";walkSteps%;TAB(17,1);"Shortest ";
  IF walkBest%>=0 THEN PRINT STR$(walkBest%) ELSE PRINT "no route"
  PRINT TAB(0,2);"Left/Right turn   Up or Space advance"
  PRINT TAB(0,3);"Down turns around     WASD also works"
ELSE
  COLOUR 2:PRINT TAB(0,0);"S O L V E R      see how a search works"
  COLOUR 3
  IF mazePreset%=1 PRINT TAB(0,1);"1 Long corridor - follow every turn"
  IF mazePreset%=2 PRINT TAB(0,1);"2 Open field - watch the wave spread"
  IF mazePreset%=3 PRINT TAB(0,1);"3 Gates - compare competing routes"
  PRINT TAB(0,2);"WASD/arrows move  SPACE wall  B/E ends"
  PRINT TAB(0,3);"P run/pause  N step  X stop  1/2/3 maze"
ENDIF
FOR y%=0 TO 10
  FOR x%=0 TO 16
    screenX%=96+x%*64:screenY%=192+y%*64
    IF maze%(x%,y%) THEN
      GCOL 0,3:RECTANGLE FILL screenX%+2,screenY%+2,60,60
    ELSE
      GCOL 0,1:RECTANGLE screenX%+2,screenY%+2,60,60
      IF mazeWalking% THEN
        IF walkPaint%(x%,y%)>0 THEN
          GCOL 0,1:CIRCLE FILL screenX%+32,screenY%+32,12
        ENDIF
      ENDIF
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
IF mazeWalking% THEN PROCwalkDraw:ENDPROC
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
COLOUR 3:IF walkReady% THEN
  PRINT TAB(0,30);"T resume   C clear   R reset   Q quit"
ELSE
  PRINT TAB(0,30);"T turtle   C clear   R reset   Q quit"
ENDIF
ENDPROC
