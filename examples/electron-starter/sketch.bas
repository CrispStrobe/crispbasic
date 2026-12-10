REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a keyboard drawing studio with editable previews.
PROCmain
END

DEF PROCmain
LOCAL key$
MODE 9
COLOUR 0,0
COLOUR 1,255,96,100
COLOUR 2,126,222,134
COLOUR 3,255,205,75
COLOUR 4,91,156,255
COLOUR 5,238,132,229
COLOUR 6,78,222,218
COLOUR 7,237,242,250
COLOUR 128:COLOUR 7
OFF
PROCsketchInit
PROCsketchScreen
PROCsketchCursor
REPEAT
  key$=FNsketchUpper$(INKEY$(5))
  IF key$<>"" AND key$<>"Q" PROCsketchAction(key$)
UNTIL key$="Q"
IF NOT sketchHelp% PROCsketchReplay
ON
ENDPROC

DEF PROCsketchInit
PRIVATE allocated%
sketchLimit%=512
IF NOT allocated% DIM sketchLines%(511,5):allocated%=TRUE
sketchX%=640:sketchY%=480
sketchAnchorX%=sketchX%:sketchAnchorY%=sketchY%
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchPen%=TRUE:sketchColour%=1:sketchStep%=16
sketchMark%=FALSE:sketchRedraw%=FALSE:sketchCount%=0:sketchStored%=0
sketchShape%=0:sketchFilled%=FALSE:sketchHelp%=FALSE:sketchCleared%=0
sketchTape%=FALSE:sketchSpan%=FALSE:sketchTravel%=FALSE
sketchNotice$="Space: cassette keys. H: drawing guide."
ENDPROC

DEF FNsketchClamp(value%,minimum%,maximum%)
IF value%<minimum% =minimum%
IF value%>maximum% =maximum%
=value%

DEF PROCsketchMove(dx%,dy%)
LOCAL nextX%,nextY%
sketchOldX%=sketchX%:sketchOldY%=sketchY%
nextX%=FNsketchClamp(sketchX%+dx%,64,1216)
nextY%=FNsketchClamp(sketchY%+dy%,160,800)
sketchMark%=sketchPen% AND sketchShape%=0 AND (nextX%<>sketchX% OR nextY%<>sketchY%)
IF sketchMark% AND sketchCount%>=sketchLimit% THEN
  sketchMark%=FALSE
  sketchNotice$="Picture full: U undo, C clear, P lift."
  ENDPROC
ENDIF
sketchX%=nextX%:sketchY%=nextY%
IF sketchMark% THEN
  IF sketchSpan% AND sketchColour%>0 THEN
    PROCsketchRecord(sketchOldX%,sketchOldY%,6)
  ELSE
    PROCsketchRecord(sketchOldX%,sketchOldY%,0)
  ENDIF
ENDIF
ENDPROC

DEF PROCsketchRecord(x%,y%,kind%)
REM One history slot per gesture, including an entire filled shape.
sketchLines%(sketchCount%,0)=x%:sketchLines%(sketchCount%,1)=y%
sketchLines%(sketchCount%,2)=sketchX%:sketchLines%(sketchCount%,3)=sketchY%
sketchLines%(sketchCount%,4)=sketchColour%:sketchLines%(sketchCount%,5)=kind%
sketchCount%+=1:sketchStored%=sketchCount%:sketchCleared%=0
sketchMark%=TRUE
ENDPROC

DEF FNsketchKind
IF sketchFilled% AND sketchShape%>1 =sketchShape%+2
=sketchShape%

DEF FNsketchReady
IF sketchShape%=1 =sketchX%<>sketchAnchorX% OR sketchY%<>sketchAnchorY%
=sketchX%<>sketchAnchorX% AND sketchY%<>sketchAnchorY%

DEF PROCsketchStart(kind%)
IF sketchCount%>=sketchLimit% THEN
  sketchNotice$="Picture full: U undo, C clear, P lift."
  ENDPROC
ENDIF
IF sketchShape%=0 sketchAnchorX%=sketchX%:sketchAnchorY%=sketchY%
sketchShape%=kind%
sketchNotice$="Move to size. Enter draws. X cancels."
ENDPROC

DEF PROCsketchFinish
IF NOT FNsketchReady THEN
  sketchNotice$="Move across AND down or up for area."
  IF sketchShape%=1 sketchNotice$="Move away from the start of the line."
  ENDPROC
ENDIF
PROCsketchRecord(sketchAnchorX%,sketchAnchorY%,FNsketchKind)
sketchShape%=0
sketchNotice$="Shape drawn. U removes the whole shape."
ENDPROC

DEF PROCsketchCancel
sketchX%=sketchAnchorX%:sketchY%=sketchAnchorY%
sketchShape%=0
sketchNotice$="Cancelled. Back at the starting point."
ENDPROC

DEF PROCsketchKey(key$)
LOCAL code%,kind%
key$=FNsketchUpper$(key$)
sketchMark%=FALSE:sketchRedraw%=(sketchShape%<>0)
IF LEN(key$)<>1 ENDPROC
IF sketchHelp% THEN
  sketchHelp%=FALSE:sketchRedraw%=TRUE
  ENDPROC
ENDIF
IF key$="H" OR key$="?" sketchHelp%=TRUE:ENDPROC
code%=ASC(key$)
IF key$="W" OR code%=139 PROCsketchMove(0,sketchStep%)
IF key$="A" OR code%=136 PROCsketchMove(-sketchStep%,0)
IF key$="S" OR code%=138 PROCsketchMove(0,-sketchStep%)
IF (key$="D" AND NOT sketchTape%) OR code%=137 PROCsketchMove(sketchStep%,0)
IF key$="J" PROCsketchMove(-sketchStep%,sketchStep%)
IF key$="K" PROCsketchMove(sketchStep%,sketchStep%)
IF key$="N" PROCsketchMove(-sketchStep%,-sketchStep%)
IF key$="M" PROCsketchMove(sketchStep%,-sketchStep%)
IF key$=" " AND sketchShape%=0 THEN
  sketchTape%=NOT sketchTape%
  sketchNotice$="WASD or arrows. F toggles line / fill."
  IF sketchTape% sketchNotice$="Arrows move. D draws. F fills a row."
ENDIF
IF key$="D" AND sketchTape% sketchSpan%=FALSE:sketchNotice$="Draw lines. F selects row fill."
IF key$="F" THEN
  sketchSpan%=NOT sketchSpan%
  IF sketchTape% sketchSpan%=TRUE
  sketchNotice$="Line mode. F switches to row fill."
  IF sketchSpan% sketchNotice$="Move to fill a row. Ink stops at ink."
ENDIF
IF key$="8" THEN
  sketchPen%=FALSE:sketchTravel%=TRUE
  sketchNotice$="Move only. Pick ink 0-7 to draw again."
ENDIF
IF key$="P" THEN
  sketchPen%=NOT sketchPen%:sketchTravel%=FALSE
  sketchNotice$="Pen lifted. You can still add shapes."
  IF sketchPen% sketchNotice$="Pen down. Move to draw freehand."
ENDIF
IF INSTR("01234567",key$)>0 THEN
  IF sketchTravel% sketchPen%=TRUE:sketchTravel%=FALSE
  sketchColour%=VAL(key$)
  sketchNotice$="Ink: "+FNsketchName$(sketchColour%)
  IF sketchColour%=0 sketchNotice$="Eraser: draw over ink. U restores it."
ENDIF
IF key$="+" OR key$="=" OR key$="]" sketchStep%=FNsketchClamp(sketchStep%*2,4,64)
IF key$="-" OR key$="[" sketchStep%=FNsketchClamp(sketchStep% DIV 2,4,64)
kind%=INSTR("LBO",key$)
IF kind%>0 PROCsketchStart(kind%)
IF sketchShape%<>0 THEN
  IF key$=" " AND sketchShape%>1 sketchFilled%=NOT sketchFilled%
  IF code%=13 PROCsketchFinish
  IF key$="X" OR code%=8 OR code%=127 PROCsketchCancel
  IF key$="U" OR key$="Y" OR key$="C" sketchNotice$="Enter to finish first, or X to cancel."
  ENDPROC
ENDIF
IF key$="U" PROCsketchUndo
IF key$="Y" PROCsketchRedo
IF key$="C" PROCsketchResetPicture
ENDPROC

DEF PROCsketchUndo
sketchMark%=FALSE
IF sketchCleared%>0 THEN
  sketchStored%=sketchCleared%:sketchCount%=sketchCleared%:sketchCleared%=0
  sketchRedraw%=TRUE:sketchNotice$="Picture restored. C clears it again."
  ENDPROC
ENDIF
IF sketchCount%=0 THEN
  sketchNotice$="Nothing to undo. Draw a line first."
  ENDPROC
ENDIF
sketchCount%-=1
sketchX%=sketchLines%(sketchCount%,0)
sketchY%=sketchLines%(sketchCount%,1)
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchRedraw%=TRUE
sketchNotice$="Last mark removed. Y restores it."
ENDPROC

DEF PROCsketchRedo
sketchMark%=FALSE
IF sketchCount%>=sketchStored% THEN
  sketchNotice$="Nothing to redo. U undoes a mark."
  ENDPROC
ENDIF
sketchX%=sketchLines%(sketchCount%,2)
sketchY%=sketchLines%(sketchCount%,3)
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchCount%+=1:sketchRedraw%=TRUE
sketchNotice$="Mark restored with its original ink."
ENDPROC

DEF PROCsketchResetPicture
REM Clearing leaves the underlying slots intact until the next committed mark.
IF sketchCount%>0 sketchCleared%=sketchCount%
sketchCount%=0:sketchStored%=0:sketchMark%=FALSE:sketchRedraw%=TRUE
sketchNotice$="Canvas cleared. Pen settings kept."
IF sketchCleared%>0 sketchNotice$="U restores the picture until you draw."
ENDPROC

DEF PROCsketchAction(key$)
LOCAL wasHelp%
wasHelp%=sketchHelp%
PROCsketchKey(key$)
IF sketchHelp% PROCsketchGuide:ENDPROC
IF wasHelp% THEN
  PROCsketchScreen
ELSE
  REM The software SDL renderer may ignore XOR. Rebuild under the cursor.
  PROCsketchReplay
  PROCsketchStatus
ENDIF
PROCsketchCursor
ENDPROC

DEF PROCsketchScreen
CLS
COLOUR 6
PRINT TAB(0,0);"SKETCH - make your own picture"
COLOUR 3
PRINT TAB(32,0);"H help"
GCOL 0,6
RECTANGLE 48,144,1184,672
PROCsketchReplay
PROCsketchStatus
ENDPROC

DEF PROCsketchClear
PROCsketchResetPicture
PROCsketchReplay
ENDPROC

DEF PROCsketchReplay
LOCAL i%
GCOL 0,0
RECTANGLE FILL 50,146,1180,668
FOR i%=0 TO sketchCount%-1
  PROCsketchStroke(i%)
NEXT
REM A preview uses the actual ink, even when erasing a filled area.
IF sketchShape%>0 AND FNsketchReady THEN
  GCOL 0,sketchColour%
  PROCsketchPlot(sketchAnchorX%,sketchAnchorY%,sketchX%,sketchY%,FNsketchKind)
ENDIF
ENDPROC

DEF PROCsketchStroke(index%)
IF index%<0 OR index%>=sketchCount% ENDPROC
GCOL 0,sketchLines%(index%,4)
PROCsketchPlot(sketchLines%(index%,0),sketchLines%(index%,1),sketchLines%(index%,2),sketchLines%(index%,3),sketchLines%(index%,5))
ENDPROC

DEF PROCsketchPlot(x%,y%,endX%,endY%,kind%)
LOCAL width%,height%
REM Fill a horizontal span only as far as existing ink (or the frame).
IF kind%=6 PLOT 77,endX%,endY%:ENDPROC
IF kind%<2 THEN
  MOVE x%,y%:DRAW endX%,endY%
  ENDPROC
ENDIF
width%=ABS(endX%-x%):height%=ABS(endY%-y%)
IF endX%<x% x%=endX%
IF endY%<y% y%=endY%
IF kind%=2 RECTANGLE x%,y%,width%,height%
IF kind%=4 RECTANGLE FILL x%,y%,width%,height%
IF kind%=3 ELLIPSE x%+width%/2,y%+height%/2,width%/2,height%/2
IF kind%=5 ELLIPSE FILL x%+width%/2,y%+height%/2,width%/2,height%/2
ENDPROC

DEF FNsketchName$(ink%)
=MID$("ERASE  RED    GREEN  YELLOW BLUE   MAGENTACYAN   WHITE  ",ink%*7+1,7)

DEF PROCsketchStatus
LOCAL pen$,i%,label$,column%,tool$,message$
COLOUR 7
PRINT TAB(0,2);SPC(39)
PRINT TAB(0,2);"X ";sketchX%;"  Y ";sketchY%;"  STEP ";sketchStep%;"  MARKS ";sketchCount%;"/512"
PRINT TAB(0,3);SPC(39)
PRINT TAB(0,4);SPC(39)
COLOUR 3
message$=sketchNotice$
IF sketchShape%=0 THEN
  pen$="LINE"
  IF sketchSpan% pen$="ROW FILL"
  IF sketchColour%=0 pen$="ERASE"
  IF NOT sketchPen% pen$="MOVE"
  PRINT TAB(0,3);pen$;
  IF sketchTape% THEN
    PRINT TAB(9,3);"Arrows D line F fill Space: PC"
  ELSE
    PRINT TAB(9,3);"WASD/arrows F fill Space: tape"
  ENDIF
ELSE
  tool$="LINE"
  IF sketchShape%=2 tool$="BOX"
  IF sketchShape%=3 tool$="OVAL"
  PRINT TAB(0,3);tool$;" ";ABS(sketchX%-sketchAnchorX%);" x ";ABS(sketchY%-sketchAnchorY%)
  IF sketchShape%>1 THEN
    label$="Space to fill"
    IF sketchFilled% label$="Space for outline"
    PRINT TAB(20,3);label$
  ENDIF
  IF FNsketchReady message$="Enter draws   X cancels   0-7 ink"
ENDIF
COLOUR 7
PRINT TAB(0,4);message$
PRINT TAB(0,28);SPC(39)
PRINT TAB(0,28);" 0 Rub"
IF sketchColour%=0 AND NOT sketchTravel% PRINT TAB(0,28);">"
FOR i%=1 TO 7
  column%=6+(i%-1)*4
  COLOUR i%
  PRINT TAB(column%,28);" ";i%
  IF sketchColour%=i% AND NOT sketchTravel% PRINT TAB(column%,28);">"
  GCOL 0,i%
  RECTANGLE FILL column%*32+68,104,20,16
NEXT
COLOUR 7
PRINT TAB(33,28);" 8 Move"
IF sketchTravel% PRINT TAB(33,28);">"
PRINT TAB(0,29);"P pen    +/- step    U undo    Y redo"
PRINT TAB(0,30);"L line  B box  O oval  C clear  Q quit"
ENDPROC

DEF PROCsketchCursor
REM Black surround and white tips stay visible on any of the seven inks.
GCOL 0,0
IF sketchShape%>0 RECTANGLE sketchAnchorX%-8,sketchAnchorY%-8,16,16
RECTANGLE FILL sketchX%-12,sketchY%-2,24,4
RECTANGLE FILL sketchX%-2,sketchY%-12,4,24
GCOL 0,7
IF sketchShape%>0 RECTANGLE sketchAnchorX%-10,sketchAnchorY%-10,20,20
LINE sketchX%-12,sketchY%,sketchX%-4,sketchY%
LINE sketchX%+4,sketchY%,sketchX%+12,sketchY%
LINE sketchX%,sketchY%-12,sketchX%,sketchY%-4
LINE sketchX%,sketchY%+4,sketchX%,sketchY%+12
GCOL 0,sketchColour%
ENDPROC

DEF PROCsketchGuide
CLS
COLOUR 6
PRINT TAB(1,1);"SKETCH    /    Drawing with the keys"
COLOUR 7
PRINT TAB(1,3);"Arrows move. +/- changes step size."
PRINT TAB(1,4);"J K up-left/right, N M down-left/right"
PRINT TAB(1,6);"0 erases. 1-7 draw in colour."
PRINT TAB(1,7);"8 moves until you choose an ink."
PRINT TAB(1,8);"P lifts or lowers the pen manually."
PRINT TAB(1,10);"F fills a row between drawn edges."
PRINT TAB(1,11);"Press F again for lines with WASD."
PRINT TAB(1,12);"Space switches to cassette controls."
PRINT TAB(1,13);"There D draws lines. F fills rows."
COLOUR 3
PRINT TAB(1,15);"Try a window"
COLOUR 7
PRINT TAB(1,17);"1. Press B to mark a corner."
PRINT TAB(1,18);"2. Move diagonally to size the box."
PRINT TAB(1,19);"3. Pick 6 for cyan. Space swaps"
PRINT TAB(4,20);"between outline and filled shapes."
PRINT TAB(1,21);"4. Enter draws. X backs out."
PRINT TAB(1,23);"Try O for an oval or L for a line."
PRINT TAB(1,24);"Shapes work even with the pen up."
PRINT TAB(1,26);"U undoes a mark. Y redoes it."
PRINT TAB(1,27);"C clears. U restores before you draw."
COLOUR 6
PRINT TAB(1,29);"Q quit    Any other key to return"
ENDPROC

DEF FNsketchUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
