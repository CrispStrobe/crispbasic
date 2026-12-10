REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a small drawing language with repeat, colour and undo.
PROCmain
END

DEF PROCmain
LOCAL command$
MODE 1
OFF
COLOUR 0,14,18,31
COLOUR 1,235,239,244
COLOUR 2,80,215,180
COLOUR 3,255,184,76
COLOUR 128:COLOUR 1
PROCturtleReset
REPEAT
  PROCturtleCanvas
  PRINT TAB(0,30);">";
  command$=FNcommand$
  PROCturtleCommand(command$)
  IF turtleHelp% PROCturtleHelp
UNTIL turtleQuit%
ON
ENDPROC

DEF PROCturtleReset
PRIVATE turtleAllocated%
REM Allocate once; clear and undo never repeatedly allocate drawing storage.
IF NOT turtleAllocated% THEN
  DIM turtleFromX(511),turtleFromY(511),turtleToX(511),turtleToY(511)
  DIM turtleInk%(511),turtleHistory(31,5),turtleOps%(15),turtleArgs(15)
  turtleAllocated%=TRUE
ENDIF
turtleLimit%=512:turtleHistoryCount%=0
turtleX=640:turtleY=576:turtleAngle=0:turtlePen%=TRUE:turtleColour%=2
turtleOldX=turtleX:turtleOldY=turtleY:turtleClipped%=FALSE
turtleLines%=0:turtleFull%=FALSE:turtleQuit%=FALSE:turtleHelp%=FALSE
turtleNotice$="Try SQUARE, STAR or SPIRAL, then Z."
turtleLast$="":turtleValid%=TRUE
ENDPROC

DEF PROCturtleCommand(command$)
LOCAL repeat%,operation%,i%,stop%,beforeX,beforeY,beforeAngle,beforePen%,beforeInk%,beforeLines%
turtleHelp%=FALSE:turtleClipped%=FALSE:turtleFull%=FALSE
IF LEN(command$)>120 THEN
  turtleLast$=LEFT$(command$,39):turtleValid%=FALSE
  turtleNotice$="Command too long (120 characters).":ENDPROC
ENDIF
command$=FNupper$(FNtrim$(command$))
IF command$="" ENDPROC
turtleLast$=command$:turtleValid%=TRUE
IF command$="Q" OR command$="QUIT" turtleQuit%=TRUE:ENDPROC
IF command$="H" OR command$="HELP" turtleHelp%=TRUE:ENDPROC
IF command$="Z" OR command$="UNDO" PROCturtleUndo:ENDPROC
IF command$="C" OR command$="CLEAR" THEN
  PROCturtleReset
  turtleNotice$="New page. Undo history cleared."
  ENDPROC
ENDIF
IF command$="SQUARE" command$="REPEAT 4 [F 140; L 90]"
IF command$="STAR" command$="REPEAT 5 [F 220; R 144]"
PROCturtleParse(command$)
IF NOT turtleValid% ENDPROC
beforeX=turtleX:beforeY=turtleY:beforeAngle=turtleAngle
beforePen%=turtlePen%:beforeInk%=turtleColour%:beforeLines%=turtleLines%
repeat%=0:stop%=FALSE
WHILE repeat%<turtleRepeats% AND NOT stop%
  operation%=0
  WHILE operation%<turtleOpCount% AND NOT stop%
    CASE turtleOps%(operation%) OF
      WHEN 1:PROCturtleTravel(turtleArgs(operation%))
      WHEN 2:PROCturtleTurn(turtleArgs(operation%))
      WHEN 3:turtlePen%=FALSE
      WHEN 4:turtlePen%=TRUE
      WHEN 5:turtleColour%=turtleArgs(operation%)
      WHEN 6:turtleX=640:turtleY=576:turtleAngle=0
      WHEN 7
        i%=0
        WHILE i%<32 AND NOT turtleFull% AND NOT turtleClipped%
          PROCturtleTravel(8+i%*5)
          IF NOT turtleFull% AND NOT turtleClipped% PROCturtleTurn(89)
          i%+=1
        ENDWHILE
    ENDCASE
    stop%=turtleClipped% OR turtleFull%
    operation%+=1
  ENDWHILE
  repeat%+=1
ENDWHILE
IF turtleX<>beforeX OR turtleY<>beforeY OR turtleAngle<>beforeAngle OR turtlePen%<>beforePen% OR turtleColour%<>beforeInk% OR turtleLines%<>beforeLines% THEN
  PROCturtleRemember(beforeX,beforeY,beforeAngle,beforePen%,beforeInk%,beforeLines%)
ENDIF
turtleNotice$="Done. Z undoes the whole command."
IF turtleClipped% turtleNotice$="Stopped at the edge. Z undoes it."
IF turtleFull% turtleNotice$="512 strokes full. Z undo or C clear."
ENDPROC

DEF PROCturtleParse(text$)
LOCAL bracket%,count$,part$,separator%,space%,verb$,argument$,value,opcode%
turtleValid%=TRUE:turtleOpCount%=0:turtleRepeats%=1
IF LEN(text$)>120 THEN
  turtleValid%=FALSE:turtleNotice$="Command too long (120 characters).":ENDPROC
ENDIF
IF LEFT$(text$,7)="REPEAT " THEN
  text$=FNtrim$(MID$(text$,8)):bracket%=INSTR(text$,"[")
  IF bracket%<2 OR RIGHT$(text$,1)<>"]" THEN
    turtleValid%=FALSE:turtleNotice$="Use REPEAT 4 [F 140; L 90]":ENDPROC
  ENDIF
  count$=FNtrim$(LEFT$(text$,bracket%-1))
  IF NOT FNisNumber(count$) THEN
    turtleValid%=FALSE:turtleNotice$="Repeat count must be 1 to 36.":ENDPROC
  ENDIF
  value=VAL(count$)
  IF value<1 OR value>36 OR value<>INT(value) THEN
    turtleValid%=FALSE:turtleNotice$="Repeat count must be 1 to 36.":ENDPROC
  ENDIF
  turtleRepeats%=value
  text$=FNtrim$(MID$(text$,bracket%+1,LEN(text$)-bracket%-1))
ENDIF
IF INSTR(text$,"[") OR INSTR(text$,"]") THEN
  turtleValid%=FALSE:turtleNotice$="Use one repeat block, without nesting.":ENDPROC
ENDIF
IF LEN(text$)=0 THEN
  turtleValid%=FALSE:turtleNotice$="Put a drawing command in the brackets.":ENDPROC
ENDIF
REM Parse every operation before moving: a typo never leaves half a picture.
REPEAT
  separator%=INSTR(text$,";")
  part$=text$
  IF separator%>0 part$=LEFT$(text$,separator%-1)
  part$=FNtrim$(part$):space%=INSTR(part$," ")
  verb$=part$:argument$=""
  IF space%>0 verb$=LEFT$(part$,space%-1):argument$=FNtrim$(MID$(part$,space%+1))
  opcode%=0:value=0
  IF verb$="F" OR verb$="FD" OR verb$="FORWARD" opcode%=1
  IF verb$="B" OR verb$="BK" OR verb$="BACK" opcode%=1
  IF verb$="L" OR verb$="LT" OR verb$="LEFT" opcode%=2
  IF verb$="R" OR verb$="RT" OR verb$="RIGHT" opcode%=2
  IF verb$="U" OR verb$="PU" OR verb$="PENUP" opcode%=3
  IF verb$="D" OR verb$="PD" OR verb$="PENDOWN" opcode%=4
  IF verb$="I" OR verb$="INK" opcode%=5
  IF verb$="HOME" opcode%=6
  IF verb$="SPIRAL" opcode%=7
  IF opcode%=0 THEN
    turtleValid%=FALSE:turtleNotice$="Unknown command. H lists the words."
  ELSE
    IF opcode%=1 OR opcode%=2 OR opcode%=5 THEN
      IF NOT FNisNumber(argument$) THEN
        turtleValid%=FALSE:turtleNotice$="A movement or ink needs a number."
      ELSE
        value=FNnumber(argument$)
        IF ABS(value)>10000 turtleValid%=FALSE:turtleNotice$="Use a number from -10000 to 10000."
        IF opcode%=5 AND (value<1 OR value>3 OR value<>INT(value)) THEN
          turtleValid%=FALSE:turtleNotice$="INK 1 white, INK 2 teal, INK 3 amber."
        ENDIF
        IF verb$="B" OR verb$="BK" OR verb$="BACK" OR verb$="R" OR verb$="RT" OR verb$="RIGHT" value=-value
      ENDIF
    ELSE
      IF argument$<>"" turtleValid%=FALSE:turtleNotice$="That command takes no number."
    ENDIF
  ENDIF
  IF turtleValid% THEN
    IF turtleOpCount%>=16 THEN
      turtleValid%=FALSE:turtleNotice$="Use at most 16 commands in a line."
    ELSE
      turtleOps%(turtleOpCount%)=opcode%:turtleArgs(turtleOpCount%)=value
      turtleOpCount%+=1
    ENDIF
  ENDIF
  IF separator%>0 THEN
    text$=MID$(text$,separator%+1)
    IF FNtrim$(text$)="" turtleValid%=FALSE:turtleNotice$="A semicolon needs a command after it."
  ENDIF
UNTIL separator%=0 OR NOT turtleValid%
ENDPROC

DEF PROCturtleRemember(x,y,angle,pen%,ink%,lines%)
LOCAL i%,field%
IF turtleHistoryCount%=32 THEN
  FOR i%=0 TO 30
    FOR field%=0 TO 5
      turtleHistory(i%,field%)=turtleHistory(i%+1,field%)
    NEXT
  NEXT
  turtleHistoryCount%=31
ENDIF
turtleHistory(turtleHistoryCount%,0)=x
turtleHistory(turtleHistoryCount%,1)=y
turtleHistory(turtleHistoryCount%,2)=angle
turtleHistory(turtleHistoryCount%,3)=pen%
turtleHistory(turtleHistoryCount%,4)=ink%
turtleHistory(turtleHistoryCount%,5)=lines%
turtleHistoryCount%+=1
ENDPROC

DEF PROCturtleUndo
IF turtleHistoryCount%=0 THEN
  turtleNotice$="Nothing to undo. Try a drawing first."
  ENDPROC
ENDIF
turtleHistoryCount%-=1
turtleX=turtleHistory(turtleHistoryCount%,0)
turtleY=turtleHistory(turtleHistoryCount%,1)
turtleAngle=turtleHistory(turtleHistoryCount%,2)
turtlePen%=turtleHistory(turtleHistoryCount%,3)
turtleColour%=turtleHistory(turtleHistoryCount%,4)
turtleLines%=turtleHistory(turtleHistoryCount%,5)
turtleOldX=turtleX:turtleOldY=turtleY
turtleClipped%=FALSE:turtleFull%=FALSE
turtleNotice$="Undone: picture, position and pen."
ENDPROC

DEF PROCturtleTravel(distance)
turtleFull%=FALSE
IF turtlePen% AND turtleLines%>=turtleLimit% THEN turtleFull%=TRUE:ENDPROC
PROCturtleMove(distance)
IF turtlePen% AND (turtleX<>turtleOldX OR turtleY<>turtleOldY) THEN
  turtleFromX(turtleLines%)=turtleOldX:turtleFromY(turtleLines%)=turtleOldY
  turtleToX(turtleLines%)=turtleX:turtleToY(turtleLines%)=turtleY
  turtleInk%(turtleLines%)=turtleColour%
  turtleLines%+=1
ENDIF
ENDPROC

DEF PROCturtleMove(distance)
LOCAL dx,dy,fraction,limit
turtleOldX=turtleX:turtleOldY=turtleY
dx=distance*COS(turtleAngle*PI/180)
dy=distance*SIN(turtleAngle*PI/180)
IF ABS(dx)<0.000000001 THEN dx=0
IF ABS(dy)<0.000000001 THEN dy=0
fraction=1
IF dx>0 THEN limit=(1248-turtleX)/dx:IF limit<fraction THEN fraction=limit
IF dx<0 THEN limit=(32-turtleX)/dx:IF limit<fraction THEN fraction=limit
IF dy>0 THEN limit=(928-turtleY)/dy:IF limit<fraction THEN fraction=limit
IF dy<0 THEN limit=(224-turtleY)/dy:IF limit<fraction THEN fraction=limit
IF fraction<0 THEN fraction=0
turtleX+=dx*fraction:turtleY+=dy*fraction
turtleClipped%=(fraction<1)
ENDPROC

DEF PROCturtleTurn(degrees)
turtleAngle+=degrees
turtleAngle-=360*INT(turtleAngle/360)
ENDPROC

DEF FNisNumber(text$)
LOCAL i%,digit%,dots%,character%,valid%
IF LEN(text$)=0 OR LEN(text$)>12 THEN =FALSE
i%=1:digit%=0:dots%=0:valid%=TRUE
IF LEFT$(text$,1)="-" OR LEFT$(text$,1)="+" THEN i%=2
WHILE i%<=LEN(text$) AND valid%
  character%=ASC(MID$(text$,i%,1))
  IF character%=46 THEN
    dots%+=1
    IF dots%>1 valid%=FALSE
  ELSE
    IF character%<48 OR character%>57 valid%=FALSE
    digit%+=1
  ENDIF
  i%+=1
ENDWHILE
=(digit%>0 AND valid%)

DEF FNnumber(text$)
IF NOT FNisNumber(text$) THEN =0
=VAL(text$)

DEF FNtrim$(text$)
WHILE LEN(text$)>0 AND LEFT$(text$,1)=" "
  text$=MID$(text$,2)
ENDWHILE
WHILE LEN(text$)>0 AND RIGHT$(text$,1)=" "
  text$=LEFT$(text$,LEN(text$)-1)
ENDWHILE
=text$

DEF FNupper$(text$)
LOCAL i%,code%,result$
IF LEN(text$)=0 =""
FOR i%=1 TO LEN(text$)
  code%=ASC(MID$(text$,i%,1))
  IF code%>=97 AND code%<=122 code%-=32
  result$+=CHR$(code%)
NEXT
=result$

DEF FNcommand$
LOCAL text$,key$,code%,overflow%
PROCcommandDraw(text$,overflow%)
REPEAT
  key$=GET$:code%=ASC(key$)
  IF code%=8 OR code%=127 THEN
    IF overflow%>0 THEN
      overflow%-=1
    ELSE
      IF LEN(text$)>0 text$=LEFT$(text$,LEN(text$)-1)
    ENDIF
  ENDIF
  IF code%>=32 AND code%<=126 THEN
    REM Keep one excess character so Return refuses an overlong command.
    REM Further characters are counted, so Backspace cannot hide overflow.
    IF LEN(text$)<121 THEN text$+=key$ ELSE overflow%+=1
  ENDIF
  IF code%<>13 AND code%<>10 PROCcommandDraw(text$,overflow%)
UNTIL code%=13 OR code%=10
=text$

DEF PROCcommandDraw(text$,overflow%)
LOCAL prompt$,tooLong%
tooLong%=(LEN(text$)>120 OR overflow%>0)
prompt$=">"
IF LEN(text$)>37 prompt$="<"
IF tooLong% prompt$="!"
COLOUR 1
PRINT TAB(0,30);SPC(39)
PRINT TAB(0,30);prompt$;RIGHT$(text$,37);
IF tooLong% THEN
  COLOUR 3
  PRINT TAB(0,27);"120 characters max; Backspace to edit. ";
ELSE
  COLOUR 2
  IF NOT turtleValid% COLOUR 3
  PRINT TAB(0,27);SPC(39)
  PRINT TAB(0,27);LEFT$(turtleNotice$,39);
ENDIF
COLOUR 1
PRINT TAB(1+LEN(RIGHT$(text$,37)),30);
ENDPROC

DEF PROCturtleCanvas
LOCAL line%,pen$
CLS
COLOUR 2
PRINT TAB(0,0);"TURTLE - draw by giving commands"
COLOUR 1
PRINT TAB(0,1);"Try REPEAT 4 [F 140; L 90]"
PRINT TAB(0,2);"SQUARE STAR SPIRAL   H help   Q quit"
GCOL 0,1
RECTANGLE 32,224,1216,704
line%=0
WHILE line%<turtleLines%
  GCOL 0,turtleInk%(line%)
  MOVE turtleFromX(line%),turtleFromY(line%)
  DRAW turtleToX(line%),turtleToY(line%)
  line%+=1
ENDWHILE
PROCturtleCursor
COLOUR 1
PRINT TAB(0,25);"X ";INT(turtleX);"  Y ";INT(turtleY);"  Angle ";INT(turtleAngle)
pen$="up"
IF turtlePen% pen$="down"
PRINT TAB(0,26);"Pen ";pen$;"  Ink ";turtleColour%;"  Lines ";turtleLines%;"/512"
COLOUR 2
IF NOT turtleValid% COLOUR 3
PRINT TAB(0,27);LEFT$(turtleNotice$,39)
COLOUR 1
PRINT TAB(0,28);LEFT$(turtleLast$,39)
PRINT TAB(0,29);"Z undo  C clear  INK 1/2/3  HOME"
ENDPROC

DEF PROCturtleCursor
LOCAL point%,angle,x,y
GCOL 0,3
FOR point%=0 TO 3
  angle=turtleAngle
  IF point%=1 THEN angle+=140
  IF point%=2 THEN angle-=140
  x=FNbound(turtleX+16*COS(angle*PI/180),32,1248)
  y=FNbound(turtleY+16*SIN(angle*PI/180),224,928)
  IF point%=0 THEN MOVE x,y ELSE DRAW x,y
NEXT
ENDPROC

DEF FNbound(value,minimum,maximum)
IF value<minimum THEN =minimum
IF value>maximum THEN =maximum
=value

DEF PROCturtleHelp
LOCAL key$
CLS
COLOUR 2
PRINT "TURTLE - a small drawing language"
COLOUR 1
PRINT
PRINT "F / FD / FORWARD number: go forward"
PRINT "B / BK / BACK number: go backwards"
PRINT "L / LEFT number: turn left"
PRINT "R / RIGHT number: turn right"
PRINT "U / PENUP    D / PENDOWN"
PRINT "INK 1 white / 2 teal / 3 amber"
PRINT "HOME: centre and face right, no line"
PRINT "Z / UNDO: undo one complete command"
PRINT "C / CLEAR: new page and empty history"
PRINT
COLOUR 2
PRINT "Separate steps with semicolons:"
COLOUR 1
PRINT "  F 100; L 90; F 100"
PRINT "Repeat a block (1 to 36 times):"
PRINT "  REPEAT 4 [F 140; L 90]"
PRINT "  REPEAT 5 [F 220; R 144]"
PRINT "Or try SQUARE, STAR or SPIRAL."
PRINT
PRINT "A typo leaves your drawing unchanged."
PRINT "Movement stops at the first edge."
PRINT "Repeat blocks cannot be nested."
PRINT "512 strokes; the last 32 commands undo."
PRINT "Q exits; any other key returns."
key$=GET$
turtleHelpQuit%=(key$="q" OR key$="Q")
turtleQuit%=turtleHelpQuit%:turtleHelp%=FALSE
ENDPROC
