REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: welcome, activity browser and shared clock.
PROCmain
END

DEF PROCmain
LOCAL key$,choice$,choice%,page%,quit%,names$(),notes$(),index%,row%,returning%
DIM names$(17),notes$(17)
names$(0)="clock":notes$(0)="Hands, digits and a shared time"
names$(1)="sketch":notes$(1)="Draw, choose ink and undo strokes"
names$(2)="piano":notes$(2)="Play, record and replay a tune"
names$(3)="marslander":notes$(3)="Land, refuel and fly on"
names$(4)="keyboard":notes$(4)="Find keys, change case, build speed"
names$(5)="dodgems":notes$(5)="Collect dots; choose your speed"
names$(6)="biorhythms":notes$(6)="Explore dates and sine curves"
names$(7)="gomoku":notes$(7)="Make five on a 19 by 19 board"
names$(8)="message":notes$(8)="Why a cassette had two sides"
names$(9)="patterns":notes$(9)="Make a new kaleidoscope"
names$(10)="bugzap":notes$(10)="Aim, fire and build accuracy"
names$(11)="island":notes$(11)="Palm trees and an animated sea"
names$(12)="planets":notes$(12)="Orbits, wire spheres and depth"
names$(13)="greeter":notes$(13)="Try a small conversation program"
names$(14)="rivergame":notes$(14)="Solve the river crossing puzzle"
names$(15)="turtle":notes$(15)="Draw by giving simple commands"
names$(16)="solver":notes$(16)="Build a maze; watch a search"
names$(17)="intro":notes$(17)="See the welcome demonstration"
REM Static integers survive CHAIN. Reserve V..Z for this collection only.
REM Z = launcher cookie; Y = page; V/W/X = clock cookie/tick/seconds.
returning%=(Z%=&454C53)
page%=0
IF returning% page%=Y% MOD 2
IF NOT returning% V%=0
PROCmenuPalette
IF NOT returning% THEN
  PROCwelcome
  key$=GET$
  IF key$="q" OR key$="Q" THEN Z%=0:ON:ENDPROC
ENDIF
quit%=FALSE
REPEAT
  PROCmenuPalette
  CLS
  COLOUR 2
  PRINT TAB(1,0);"ELECTRON STARTER"
  COLOUR 3
  PRINT TAB(1,1);"18 activities to play, learn and edit"
  COLOUR 1
  PRINT TAB(1,3);"CHOOSE AN ACTIVITY             ";page%+1;"/2"
  FOR index%=page%*9 TO page%*9+8
    row%=5+(index% MOD 9)*2
    COLOUR 2
    PRINT TAB(1,row%);RIGHT$(" "+STR$(index%+1),2);"  ";FNmenuUpper$(names$(index%))
    COLOUR 3
    PRINT TAB(5,row%+1);notes$(index%)
  NEXT
  COLOUR 1
  PRINT TAB(1,24);"N/P page   D welcome   T set clock"
  PRINT TAB(1,25);"Q exits. Activity Q returns here."
  COLOUR 3
  PRINT TAB(1,27);"Number or command, then Return:"
  PRINT TAB(1,29);
  ON
  INPUT LINE choice$
  OFF
  choice$=FNmenuUpper$(choice$)
  IF choice$="Q" quit%=TRUE
  IF choice$="N" OR choice$="P" page%=1-page%
  IF choice$="T" PROCmenuSetClock
  IF choice$="D" OR choice$="18" THEN
    PROCwelcome:key$=GET$
    IF key$="q" OR key$="Q" quit%=TRUE
  ENDIF
  choice%=FNmenuNumber(choice$)
  IF choice%>0 AND choice%<18 THEN
    Y%=page%
    PROClaunch(names$(choice%-1))
  ENDIF
UNTIL quit%
Z%=0:V%=0
CLS
COLOUR 3
PRINT "Thanks for exploring Electron Starter."
PRINT "Try changing a few lines next time."
ON
ENDPROC

DEF PROCmenuPalette
MODE 1
OFF
COLOUR 0,10,16,24
COLOUR 1,94,196,151
COLOUR 2,255,204,102
COLOUR 3,237,241,234
COLOUR 3
ENDPROC

DEF FNmenuNumber(text$)
LOCAL i%,digit%
IF LEN(text$)<1 OR LEN(text$)>2 THEN =0
FOR i%=1 TO LEN(text$)
  digit%=ASC(MID$(text$,i%,1))
  IF digit%<48 OR digit%>57 THEN =0
NEXT
digit%=VAL(text$)
IF digit%<1 OR digit%>18 THEN =0
=digit%

DEF FNmenuUpper$(text$)
LOCAL i%,code%,result$
IF LEN(text$)=0 THEN =""
result$=""
FOR i%=1 TO LEN(text$)
  code%=ASC(MID$(text$,i%,1))
  IF code%>=97 AND code%<=122 code%-=32
  result$+=CHR$(code%)
NEXT
=result$

DEF PROClaunch(name$)
LOCAL key$
ON ERROR LOCAL Z%=0:PRINT TAB(0,30);"Cannot load ";name$;". Press a key.";:key$=GET$:ENDPROC
Z%=&454C53
CHAIN @dir$+"menu/"+name$+".bbc"
ENDPROC

DEF FNmenuClockValid(text$)
LOCAL i%,code%,valid%
IF LEN(text$)<>8 THEN =FALSE
IF MID$(text$,3,1)<>":" OR MID$(text$,6,1)<>":" THEN =FALSE
valid%=TRUE
FOR i%=1 TO 8
  IF i%<>3 AND i%<>6 THEN
    code%=ASC(MID$(text$,i%,1))
    IF code%<48 OR code%>57 valid%=FALSE
  ENDIF
NEXT
IF NOT valid% THEN =FALSE
=(VAL(LEFT$(text$,2))<24 AND VAL(MID$(text$,4,2))<60 AND VAL(RIGHT$(text$,2))<60)

DEF PROCmenuSetClock
LOCAL value$
CLS
PRINT TAB(1,2);"SET THE COLLECTION CLOCK"
PRINT TAB(1,5);"Enter HH:MM:SS, for example 14:30:00."
PRINT TAB(1,7);"CLOCK keeps time while you explore."
PRINT TAB(1,9);"Q returns without changing it."
REPEAT
  PRINT TAB(1,12);SPC(38)
  PRINT TAB(1,12);
  ON:INPUT LINE value$:OFF
  IF FNmenuUpper$(value$)="Q" ENDPROC
  IF NOT FNmenuClockValid(value$) PRINT TAB(1,15);"Use 00-23 hours and 00-59 min/sec."
UNTIL FNmenuClockValid(value$)
X%=VAL(LEFT$(value$,2))*3600+VAL(MID$(value$,4,2))*60+VAL(RIGHT$(value$,2))
W%=TIME:V%=&434C4B
ENDPROC

DEF PROCwelcome
LOCAL ring%,point%,angle,radius,x%,y%
CLS
GCOL 0,1
RECTANGLE 32,96,1216,896
RECTANGLE 44,108,1192,872
COLOUR 2
PRINT TAB(4,3);"WELCOME TO ELECTRON STARTER"
COLOUR 3
PRINT TAB(4,6);"A keyboard. A screen. An idea."
FOR ring%=1 TO 9
  GCOL 0,1+(ring% MOD 3)
  radius=24+ring%*24
  FOR point%=0 TO 12
    angle=point%*PI/6+ring%*PI/36
    x%=640+radius*COS(angle)
    y%=500+radius*SIN(angle)
    IF point%=0 THEN MOVE x%,y% ELSE DRAW x%,y%
  NEXT
NEXT
SOUND 17,-8,53,2
SOUND 1,-8,69,2
SOUND 1,-8,81,3
COLOUR 3
PRINT TAB(4,25);"Play something. Learn something."
PRINT TAB(4,27);"Press a key to explore. Q exits."
ENDPROC
