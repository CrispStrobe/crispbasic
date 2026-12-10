REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: editable keyboard sketch activity.
PROCmain
END

DEF PROCmain
LOCAL key$
MODE 1
COLOUR 0,0
COLOUR 1,7
COLOUR 2,6
COLOUR 3,3
COLOUR 1
OFF
PROCsketchInit
PROCsketchScreen
PROCsketchCursor
REPEAT
  key$=FNsketchUpper$(INKEY$(5))
  IF key$<>"" PROCsketchAction(key$)
UNTIL key$="Q"
PROCsketchCursor
ON
ENDPROC

DEF PROCsketchInit
PRIVATE allocated%
sketchLimit%=512
IF NOT allocated% DIM sketchLines%(511,4):allocated%=TRUE
sketchX%=640:sketchY%=480
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchPen%=TRUE:sketchColour%=1:sketchStep%=16
sketchMark%=FALSE:sketchRedraw%=FALSE:sketchCount%=0:sketchStored%=0
sketchNotice$="Draw, lift the pen, undo and redo."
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
sketchMark%=sketchPen% AND (nextX%<>sketchX% OR nextY%<>sketchY%)
IF sketchMark% AND sketchCount%>=sketchLimit% THEN
  sketchMark%=FALSE
  sketchNotice$="Picture full: U undo, C clear, P lift."
  ENDPROC
ENDIF
sketchX%=nextX%:sketchY%=nextY%
IF sketchMark% THEN
  sketchLines%(sketchCount%,0)=sketchOldX%
  sketchLines%(sketchCount%,1)=sketchOldY%
  sketchLines%(sketchCount%,2)=sketchX%
  sketchLines%(sketchCount%,3)=sketchY%
  sketchLines%(sketchCount%,4)=sketchColour%
  sketchCount%+=1
  REM A new stroke replaces the undone branch; pen-up travel keeps redo.
  sketchStored%=sketchCount%
ENDIF
ENDPROC

DEF PROCsketchKey(key$)
LOCAL code%
key$=FNsketchUpper$(key$)
sketchMark%=FALSE:sketchRedraw%=FALSE
IF LEN(key$)<>1 ENDPROC
code%=ASC(key$)
IF key$="W" OR code%=139 PROCsketchMove(0,sketchStep%)
IF key$="A" OR code%=136 PROCsketchMove(-sketchStep%,0)
IF key$="S" OR code%=138 PROCsketchMove(0,-sketchStep%)
IF key$="D" OR code%=137 PROCsketchMove(sketchStep%,0)
IF key$="P" THEN
  sketchPen%=NOT sketchPen%
  sketchNotice$="Pen lifted: move without drawing."
  IF sketchPen% sketchNotice$="Pen down: movement adds a stroke."
ENDIF
IF key$="1" OR key$="2" OR key$="3" THEN
  sketchColour%=VAL(key$)
  sketchNotice$="Ink changed: existing strokes stay."
ENDIF
IF key$="+" OR key$="=" OR key$="]" THEN
  sketchStep%=FNsketchClamp(sketchStep%*2,4,64)
  sketchNotice$="Fine: 4   Normal: 16   Coarse: 64"
ENDIF
IF key$="-" OR key$="[" THEN
  sketchStep%=FNsketchClamp(sketchStep% DIV 2,4,64)
  sketchNotice$="Fine: 4   Normal: 16   Coarse: 64"
ENDIF
IF key$="U" PROCsketchUndo
IF key$="Y" PROCsketchRedo
IF key$="C" PROCsketchResetPicture
ENDPROC

DEF PROCsketchUndo
sketchMark%=FALSE
IF sketchCount%=0 THEN
  sketchNotice$="Nothing to undo. Draw a line first."
  ENDPROC
ENDIF
sketchCount%-=1
sketchX%=sketchLines%(sketchCount%,0)
sketchY%=sketchLines%(sketchCount%,1)
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchRedraw%=TRUE
sketchNotice$="Last stroke removed. Y restores it."
ENDPROC

DEF PROCsketchRedo
sketchMark%=FALSE
IF sketchCount%>=sketchStored% THEN
  sketchNotice$="Nothing to redo. U undoes a stroke."
  ENDPROC
ENDIF
sketchX%=sketchLines%(sketchCount%,2)
sketchY%=sketchLines%(sketchCount%,3)
sketchOldX%=sketchX%:sketchOldY%=sketchY%
sketchCount%+=1:sketchRedraw%=TRUE
sketchNotice$="Stroke restored with its original ink."
ENDPROC

DEF PROCsketchResetPicture
sketchCount%=0:sketchStored%=0:sketchMark%=FALSE:sketchRedraw%=TRUE
sketchNotice$="Canvas cleared. Your pen settings stay."
ENDPROC

DEF PROCsketchAction(key$)
PROCsketchCursor
PROCsketchKey(key$)
IF sketchRedraw% THEN
  PROCsketchReplay
ELSE
  IF sketchMark% PROCsketchStroke(sketchCount%-1)
ENDIF
PROCsketchStatus
PROCsketchCursor
ENDPROC

DEF PROCsketchScreen
CLS
COLOUR 1
PRINT TAB(0,0);"SKETCH - make your own picture"
GCOL 0,1
RECTANGLE 52,148,1176,664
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
RECTANGLE FILL 64,160,1152,640
FOR i%=0 TO sketchCount%-1
  PROCsketchStroke(i%)
NEXT
ENDPROC

DEF PROCsketchStroke(index%)
IF index%<0 OR index%>=sketchCount% ENDPROC
GCOL 0,sketchLines%(index%,4)
MOVE sketchLines%(index%,0),sketchLines%(index%,1)
DRAW sketchLines%(index%,2),sketchLines%(index%,3)
ENDPROC

DEF PROCsketchStatus
LOCAL pen$,i%,label$,column%
COLOUR 1
PRINT TAB(0,2);SPC(39)
PRINT TAB(0,2);"X ";sketchX%;" Y ";sketchY%;" STEP ";sketchStep%;" LINES ";sketchCount%;"/512"
PRINT TAB(0,3);SPC(39)
PRINT TAB(0,3);sketchNotice$
PRINT TAB(0,28);SPC(39)
FOR i%=1 TO 3
  column%=(i%-1)*9
  label$="1 WHITE"
  IF i%=2 label$="2 CYAN"
  IF i%=3 label$="3 YELLOW"
  COLOUR i%
  PRINT TAB(column%,28);" ";label$
  IF sketchColour%=i% PRINT TAB(column%,28);">"
NEXT
pen$="UP"
IF sketchPen% pen$="DOWN"
COLOUR 1
PRINT TAB(28,28);"P PEN ";pen$
PRINT TAB(0,29);"WASD/arrows  +/- step  U undo  Y redo"
PRINT TAB(0,30);"C clear  Q quit  Lift pen to move"
ENDPROC

DEF PROCsketchCursor
GCOL 3,3
MOVE sketchX%-8,sketchY%
DRAW sketchX%+8,sketchY%
MOVE sketchX%,sketchY%-8
DRAW sketchX%,sketchY%+8
GCOL 0,sketchColour%
ENDPROC

DEF FNsketchUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
