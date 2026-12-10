REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: three keyboard lessons with a drawn key guide.
PROCmain
END

DEF PROCmain
LOCAL key$,stage%,exercise%,quit%,started%,elapsed%,drawTick%,oldErrors%,menu%
MODE 1
OFF
COLOUR 0,14,18,31
COLOUR 1,235,239,244
COLOUR 2,80,215,180
COLOUR 3,255,184,76
COLOUR 128:COLOUR 1
stage%=1:exercise%=0:quit%=FALSE:menu%=TRUE
REPEAT
  IF menu% THEN
    PROCkeyboardMenu
    REPEAT
      key$=INKEY$(10)
      IF key$="q" OR key$="Q" quit%=TRUE
    UNTIL quit% OR key$=" " OR INSTR("123",key$)>0 AND LEN(key$)=1
    IF key$<>" " AND NOT quit% stage%=VAL(key$)
    IF key$=" " stage%=1:exercise%=0
    menu%=FALSE
  ENDIF
  IF NOT quit% THEN
    PROCkeyboardLesson(stage%,exercise%)
    started%=TIME:drawTick%=TIME
    PROCkeyboardDraw(0,FALSE)
    REPEAT
      key$=INKEY$(1)
      IF key$=CHR$(9) menu%=TRUE
      IF key$<>"" AND NOT menu% THEN
        keyboardLast$=key$:oldErrors%=typingErrors%
        PROCtypeKey(key$)
        keyboardWrong%=(typingErrors%>oldErrors%)
      ENDIF
      elapsed%=FNtypingElapsed(TIME,started%)
      IF key$<>"" OR FNtypingElapsed(TIME,drawTick%)>=100 THEN
        PROCkeyboardDraw(elapsed%,FALSE):drawTick%=TIME
      ENDIF
    UNTIL typingDone% OR typingQuit% OR menu%
    IF typingQuit% quit%=TRUE
    IF typingDone% AND NOT quit% THEN
      PROCkeyboardDraw(elapsed%,TRUE)
      REPEAT
        key$=INKEY$(10)
      UNTIL key$=" " OR key$="r" OR key$="R" OR key$="q" OR key$="Q" OR key$=CHR$(9)
      IF key$="q" OR key$="Q" quit%=TRUE
      IF key$=CHR$(9) menu%=TRUE
      IF key$=" " THEN
        stage%+=1
        IF stage%>3 stage%=3:exercise%=(exercise%+1) MOD 4
      ENDIF
    ENDIF
  ENDIF
UNTIL quit%
ON
ENDPROC

DEF PROCkeyboardLesson(stage%,exercise%)
LOCAL target$
IF stage%<1 OR stage%>3 stage%=1
keyboardStage%=stage%:keyboardLast$="":keyboardWrong%=FALSE
CASE stage% OF
  WHEN 1:target$="asdfjkl;1234567890"
  WHEN 2:target$="aA sS dD fF zZ"
  WHEN 3
    CASE exercise% MOD 4 OF
      WHEN 0:target$="a small step starts a long journey"
      WHEN 1:target$="bright stars shine over calm water"
      WHEN 2:target$="slow and steady fingers find a rhythm"
      OTHERWISE:target$="write a line and watch it come alive"
    ENDCASE
ENDCASE
PROCtypeReset(target$)
ENDPROC

DEF PROCtypeReset(target$)
typingTarget$=target$
typingGood%=0:typingErrors%=0
typingDone%=(LEN(target$)=0):typingQuit%=0
ENDPROC

DEF PROCtypeKey(key$)
IF LEN(key$)<>1 OR typingDone% OR typingQuit% THEN ENDPROC
IF key$="q" OR key$="Q" THEN typingQuit%=TRUE:ENDPROC
IF ASC(key$)<32 OR ASC(key$)>126 THEN ENDPROC
IF key$=MID$(typingTarget$,typingGood%+1,1) THEN
  typingGood%+=1
ELSE
  typingErrors%+=1
ENDIF
typingDone%=(typingGood%=LEN(typingTarget$))
ENDPROC

DEF FNtypingAccuracy
IF typingGood%+typingErrors%=0 THEN =1
=typingGood%/(typingGood%+typingErrors%)

DEF FNtypingRate(centiseconds%)
IF centiseconds%<1 THEN centiseconds%=1
=typingGood%*6000/centiseconds%

DEF FNtypingElapsed(now%,then%)
LOCAL elapsed
elapsed=now%-then%
IF elapsed<0 elapsed+=4294967296
=elapsed

DEF FNkeyboardKey$(key$)
LOCAL position%
IF LEN(key$)<>1 =""
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
position%=INSTR("!"+CHR$(34)+"#$%&'()",key$)
IF position%>0 =MID$("123456789",position%,1)
=key$

DEF FNkeyboardShift(key$)
IF LEN(key$)<>1 =FALSE
=(ASC(key$)>=65 AND ASC(key$)<=90)

DEF PROCkeyboardMenu
CLS
COLOUR 2
PRINT TAB(0,0);"K E Y B O A R D       find your rhythm"
COLOUR 1
PRINT TAB(0,2);"1  FIND       Follow the highlighted key"
PRINT TAB(0,4);"2  CASE       Try Shift and Caps Lock"
PRINT TAB(0,6);"3  TYPE       Practise a whole sentence"
PRINT TAB(0,8);"SPACE: begin all three     Q: quit"
PRINT TAB(0,10);"The guide lights the key you need next."
keyboardLast$="":keyboardWrong%=FALSE
PROCkeyboardDiagram("a")
COLOUR 1
PRINT TAB(0,29);"Use your keyboard. Take your time."
PRINT TAB(0,30);"TAB returns to this lesson menu."
ENDPROC

DEF PROCkeyboardDraw(elapsed%,finished%)
LOCAL heading$,next$,progress$
CLS
COLOUR 2
PRINT TAB(0,0);"K E Y B O A R D       find your rhythm"
COLOUR 1
CASE keyboardStage% OF
  WHEN 1:heading$="1 / FIND - follow the light"
  WHEN 2:heading$="2 / CASE - make the case match"
  OTHERWISE:heading$="3 / TYPE - a sentence at your pace"
ENDCASE
PRINT TAB(0,2);heading$
IF keyboardStage%=2 THEN
  PRINT TAB(0,4);"Upper case? Use Shift or Caps Lock."
ELSE
  PRINT TAB(0,4);"A wrong key counts; then try again."
ENDIF
PRINT TAB(0,6);typingTarget$
COLOUR 2
progress$=LEFT$(typingTarget$,typingGood%)
IF NOT finished% progress$+="_"
PRINT TAB(0,7);progress$
COLOUR 1
PRINT TAB(0,9);"Correct ";typingGood%;"/";LEN(typingTarget$);"  Errors ";typingErrors%;"  ";INT(elapsed%/100);"s"
PRINT TAB(0,10);"Accuracy ";INT(FNtypingAccuracy*100+0.5);"%    ";INT(FNtypingRate(elapsed%));" chars/min"
next$=MID$(typingTarget$,typingGood%+1,1)
PROCkeyboardDiagram(next$)
COLOUR 1
IF finished% THEN
  COLOUR 2
  PRINT TAB(0,29);"Lesson complete. SPACE: next lesson"
  COLOUR 1
  PRINT TAB(0,30);"R: repeat    TAB: menu    Q: quit"
ELSE
  PRINT TAB(0,29);"Teal: next key. Amber: try that again."
  PRINT TAB(0,30);"TAB: lesson menu    Q: quit"
ENDIF
ENDPROC

DEF PROCkeyboardDiagram(next$)
LOCAL row%,i%,x%,y%,keys$,key$,expected$,colour%
expected$=FNkeyboardKey$(next$)
FOR row%=0 TO 3
  CASE row% OF
    WHEN 0:keys$="1234567890-=":x%=64
    WHEN 1:keys$="QWERTYUIOP[]":x%=64
    WHEN 2:keys$="ASDFGHJKL;'":x%=112
    WHEN 3:keys$="ZXCVBNM,./":x%=208
  ENDCASE
  y%=552-row%*92
  FOR i%=1 TO LEN(keys$)
    key$=MID$(keys$,i%,1):colour%=0
    IF keyboardWrong% AND key$=FNkeyboardKey$(keyboardLast$) colour%=3
    IF key$=expected$ colour%=2
    PROCkeyboardCap(x%+(i%-1)*96,y%,88,key$,colour%)
  NEXT
NEXT
colour%=0
IF FNkeyboardShift(next$) colour%=2
PROCkeyboardCap(64,184,288,"SHIFT",colour%)
colour%=0
IF next$=" " colour%=2
PROCkeyboardCap(384,184,512,"SPACE",colour%)
PROCkeyboardCap(928,184,288,"RETURN",0)
ENDPROC

DEF PROCkeyboardCap(x%,y%,width%,label$,colour%)
LOCAL ink%
GCOL 0,colour%
RECTANGLE FILL x%,y%,width%,76
GCOL 0,1
RECTANGLE x%,y%,width%,76
ink%=1
IF colour%>0 ink%=0
GCOL 0,ink%
VDU 5
MOVE x%+(width%-LEN(label$)*32)/2,y%+56
PRINT label$;
VDU 4
ENDPROC
