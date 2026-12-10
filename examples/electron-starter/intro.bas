REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: welcome, activity browser and shared clock.
PROCmain
END

DEF PROCmain
LOCAL key$,choice$,choice%,quit%,returning%,info%
PROCmenuInit
REM Static integers survive CHAIN. Reserve U..Z for this collection only.
REM U/Y = selection/page; Z = launcher; V/W/X = clock cookie/tick/seconds.
returning%=(Z%=&454C53)
IF returning% THEN
  menuPage%=ABS(Y%) MOD 2
  menuSelection%=menuPage%*9
  IF U%>=menuPage%*9 AND U%<menuPage%*9+9 menuSelection%=U%
ENDIF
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
  PROCmenuDraw
  choice$=FNmenuRead$
  IF choice$="Q" quit%=TRUE
  IF choice$="N" OR choice$="P" PROCmenuMove(9)
  IF choice$="T" PROCmenuSetClock
  IF choice$="H" PROCmenuHelp
  IF LEFT$(choice$,1)="?" THEN
    info%=FNmenuChoice(MID$(choice$,2))
    IF LEN(choice$)=1 info%=menuSelection%+1
    IF info%>0 THEN
      key$=FNmenuInfo$(info%-1)
      choice$=""
      IF key$=CHR$(13) OR key$=" " choice$=STR$(info%)
    ELSE
      menuNotice$="Try ?3 or ?piano for activity help."
    ENDIF
  ENDIF
  choice%=FNmenuChoice(choice$)
  IF choice$="D" choice%=18
  IF choice%>0 THEN
    menuSelection%=choice%-1:menuPage%=menuSelection% DIV 9
    IF choice%=18 THEN
      PROCwelcome:key$=GET$
      IF key$="q" OR key$="Q" quit%=TRUE
    ELSE
      Y%=menuPage%:U%=menuSelection%
      PROClaunch(menuNames$(menuSelection%))
    ENDIF
  ENDIF
  IF choice%=0 AND choice$<>"" AND INSTR("|N|P|T|H|Q|","|"+choice$+"|")=0 AND LEFT$(choice$,1)<>"?" menuNotice$="Unknown choice. Try a name, 1-18 or H."
UNTIL quit%
Z%=0:V%=0:U%=0:Y%=0
CLS
COLOUR 3
PRINT "Thanks for exploring Electron Starter."
PRINT "Try changing a few lines next time."
ON
ENDPROC

DEF PROCmenuInit
DIM menuNames$(17),menuNotes$(17),menuControls$(17),menuTry$(17)
menuNames$(0)="clock":menuNotes$(0)="Hands, digits and a shared time"
menuNames$(1)="sketch":menuNotes$(1)="Draw in colour; undo and redo"
menuNames$(2)="piano":menuNotes$(2)="Play, record and replay a tune"
menuNames$(3)="marslander":menuNotes$(3)="Read the instruments; land safely"
menuNames$(4)="keyboard":menuNotes$(4)="Find keys, match case, build speed"
menuNames$(5)="dodgems":menuNotes$(5)="Collect dots; choose your speed"
menuNames$(6)="biorhythms":menuNotes$(6)="Explore dates and sine curves"
menuNames$(7)="gomoku":menuNotes$(7)="Make five on a 19 by 19 board"
menuNames$(8)="message":menuNotes$(8)="Why a cassette had two sides"
menuNames$(9)="patterns":menuNotes$(9)="Make a new kaleidoscope"
menuNames$(10)="bugzap":menuNotes$(10)="Aim, fire and build a hit streak"
menuNames$(11)="island":menuNotes$(11)="Palm trees and an animated sea"
menuNames$(12)="planets":menuNotes$(12)="Orbits, wire spheres and depth"
menuNames$(13)="greeter":menuNotes$(13)="Try a small conversation program"
menuNames$(14)="rivergame":menuNotes$(14)="Cross safely; undo or ask a hint"
menuNames$(15)="turtle":menuNotes$(15)="Draw with commands and repeats"
menuNames$(16)="solver":menuNotes$(16)="Build a maze; step through search"
menuNames$(17)="intro":menuNotes$(17)="See the welcome demonstration"
menuControls$(0)="R set time. Q return."
menuControls$(1)="Arrows/WASD move. P pen. 1/2/3 ink."
menuControls$(2)="A W S E D F T G Y H U J K play."
menuControls$(3)="Y/X tilt. Space thrust. P pause."
menuControls$(4)="1/2/3 lessons. Space begin. Tab menu."
menuControls$(5)="Arrows/WASD steer. +/- speed. P pause."
menuControls$(6)="Enter dates as DD/MM/YYYY. R repeat."
menuControls$(7)="Arrows move. Space place. F first."
menuControls$(8)="Any key: next page. Q return."
menuControls$(9)="N new pattern. R reset. Q return."
menuControls$(10)="Arrows/A/D aim. Space fire. P pause."
menuControls$(11)="T wind. B boat. P pause. Q return."
menuControls$(12)="V view. +/- speed. P pause. R reset."
menuControls$(13)="Type your name; try greeting styles."
menuControls$(14)="0 alone. F fox. C chicken. G grain."
menuControls$(15)="F/B distance. L/R angle. H help."
menuControls$(16)="Arrows move. Space wall. P search."
menuControls$(17)="A geometric drawing and a short tune."
menuTry$(0)="Set 23:59:55; watch midnight pass."
menuTry$(1)="Draw a house, undo a line, redo it."
menuTry$(2)="Play A S D F G; press P to replay."
menuTry$(3)="Watch your drift before touchdown."
menuTry$(4)="Repeat one lesson and beat your rate."
menuTry$(5)="Start slowly; queue your next turn."
menuTry$(6)="Try 28/02/2000 and 01/03/2000."
menuTry$(7)="Block four before making your five."
menuTry$(8)="Think about loading from a cassette."
menuTry$(9)="Notice symmetry as the picture grows."
menuTry$(10)="Lead the target instead of chasing it."
menuTry$(11)="Add wind; compare the wave shapes."
menuTry$(12)="Switch views; watch near/far objects."
menuTry$(13)="What rule makes each reply change?"
menuTry$(14)="Find a safe route in seven crossings."
menuTry$(15)="A square: REPEAT 4 [F 140; L 90]"
menuTry$(16)="N: one search step. Watch the queue."
menuTry$(17)="Pick an activity, then edit its code."
menuPage%=0:menuSelection%=0:menuNotice$=""
ENDPROC

DEF PROCmenuDraw
LOCAL index%,row%
CLS
COLOUR 2:PRINT TAB(1,0);"ELECTRON STARTER"
COLOUR 3:PRINT TAB(1,1);"18 activities to play, learn and edit"
COLOUR 1:PRINT TAB(1,3);"CHOOSE AN ACTIVITY             ";menuPage%+1;"/2"
FOR index%=menuPage%*9 TO menuPage%*9+8
  row%=5+(index% MOD 9)*2
  COLOUR 2
  IF index%=menuSelection% PRINT TAB(0,row%);">"
  PRINT TAB(1,row%);RIGHT$(" "+STR$(index%+1),2);"  ";FNmenuUpper$(menuNames$(index%))
  COLOUR 3:PRINT TAB(5,row%+1);menuNotes$(index%)
NEXT
COLOUR 1:PRINT TAB(1,24);"Arrows browse   Return play   Tab info"
PRINT TAB(1,25);"N/P page  H help  T clock  Q exit"
COLOUR 3:PRINT TAB(1,27);"Or type a name, number or ?name:"
COLOUR 2:PRINT TAB(1,30);menuNotice$
menuNotice$=""
COLOUR 3
ENDPROC

DEF PROCmenuMove(delta%)
menuSelection%=(menuSelection%+delta%+36) MOD 18
menuPage%=menuSelection% DIV 9
ENDPROC

DEF FNmenuRead$
LOCAL key$,text$,code%
text$=""
REPEAT
  PRINT TAB(1,29);LEFT$(text$+"_"+STRING$(37," "),38)
  key$=GET$:code%=ASC(key$)
  IF code%=136 OR code%=137 OR code%=138 OR code%=139 THEN
    IF code%=136 OR code%=137 PROCmenuMove(9)
    IF code%=138 PROCmenuMove(1)
    IF code%=139 PROCmenuMove(-1)
    text$="":PROCmenuDraw
  ENDIF
  IF code%=9 THEN ="?"+STR$(menuSelection%+1)
  IF code%=8 OR code%=127 THEN
    IF LEN(text$)>0 text$=LEFT$(text$,LEN(text$)-1)
  ENDIF
  IF code%>=32 AND code%<=126 AND LEN(text$)<36 text$+=key$
UNTIL code%=13 OR code%=10
text$=FNmenuTrim$(FNmenuUpper$(text$))
IF text$="" text$=STR$(menuSelection%+1)
=text$

DEF FNmenuChoice(text$)
LOCAL index%,choice%
text$=FNmenuTrim$(FNmenuUpper$(text$))
choice%=FNmenuNumber(text$)
IF choice%>0 THEN =choice%
FOR index%=0 TO 17
  IF text$=FNmenuUpper$(menuNames$(index%)) choice%=index%+1
NEXT
=choice%

DEF FNmenuTrim$(text$)
WHILE LEN(text$)>0 AND LEFT$(text$,1)=" "
  text$=MID$(text$,2)
ENDWHILE
WHILE LEN(text$)>0 AND RIGHT$(text$,1)=" "
  text$=LEFT$(text$,LEN(text$)-1)
ENDWHILE
=text$

DEF FNmenuInfo$(index%)
LOCAL key$
CLS
COLOUR 2:PRINT TAB(1,2);FNmenuUpper$(menuNames$(index%))
COLOUR 3:PRINT TAB(1,4);menuNotes$(index%)
COLOUR 1:PRINT TAB(1,7);"CONTROLS"
COLOUR 3:PRINT TAB(1,9);menuControls$(index%)
IF index%=17 THEN
  PRINT TAB(1,11);"Q exits from the welcome screen."
ELSE
  PRINT TAB(1,11);"Q returns here from the activity."
ENDIF
COLOUR 1:PRINT TAB(1,14);"TRY THIS"
COLOUR 3:PRINT TAB(1,16);menuTry$(index%)
COLOUR 1:PRINT TAB(1,19);"EXPLORE THE CODE"
COLOUR 3:PRINT TAB(1,21);menuNames$(index%);".bas"
PRINT TAB(1,23);"Change one number and run it again."
COLOUR 2:PRINT TAB(1,27);"Return/Space play. Any other key back."
key$=GET$
=key$

DEF PROCmenuHelp
LOCAL key$
CLS
COLOUR 2:PRINT TAB(1,2);"YOUR FIRST FIVE MINUTES"
COLOUR 3
PRINT TAB(1,5);"1  KEYBOARD: get comfortable typing."
PRINT TAB(1,8);"2  SKETCH or PIANO: make something."
PRINT TAB(1,11);"3  RIVERGAME: reason through a puzzle."
PRINT TAB(1,14);"4  TURTLE: give the computer commands."
COLOUR 1:PRINT TAB(1,18);"FIND YOUR WAY"
COLOUR 3
PRINT TAB(1,20);"Arrows browse; Return starts a program."
PRINT TAB(1,22);"Tab or ?piano shows an activity card."
PRINT TAB(1,24);"Names and numbers work on either page."
PRINT TAB(1,26);"Q in an activity brings the menu back."
COLOUR 2:PRINT TAB(1,29);"Press any key to return to the menu."
key$=GET$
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
