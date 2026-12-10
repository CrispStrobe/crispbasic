REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: guided practice, case experiments and timed key finding.
PROCmain
END

DEF PROCmain
LOCAL key$,stage%,exercise%,quit%,started%,elapsed%,drawTick%,menu%,retry%,active%
MODE 1
OFF
COLOUR 0,14,18,31
COLOUR 1,235,239,244
COLOUR 2,80,215,180
COLOUR 3,255,184,76
COLOUR 128:COLOUR 1
stage%=1:exercise%=0:quit%=FALSE:menu%=TRUE:retry%=FALSE
REPEAT
  IF menu% THEN
    PROCkeyboardMenu
    REPEAT
      key$=INKEY$(10)
      IF key$="q" OR key$="Q" quit%=TRUE
      IF key$="l" OR key$="L" THEN
        PROCkeyboardLayoutChange
        PROCkeyboardMenu
      ENDIF
    UNTIL quit% OR key$=" " OR INSTR("123456",key$)>0 AND LEN(key$)=1
    IF key$<>" " AND NOT quit% stage%=VAL(key$)
    IF key$=" " stage%=1
    exercise%=0:menu%=FALSE
  ENDIF
  IF NOT quit% THEN
    IF retry% THEN
      PROCtypeReset(typingTarget$)
    ELSE
      PROCkeyboardLesson(stage%,exercise%)
    ENDIF
    retry%=FALSE
    PROCkeyboardDraw(0,FALSE)
    active%=0:started%=TIME:drawTick%=TIME
    REPEAT
      key$=INKEY$(1)
      elapsed%=active%+FNtypingElapsed(TIME,started%)
      IF key$=CHR$(9) menu%=TRUE
      IF key$<>"" AND NOT menu% THEN
        IF stage%=5 THEN
          PROChuntKey(key$,elapsed%)
          IF keyboardReview% THEN
            PROCkeyboardDraw(elapsed%,FALSE)
            REPEAT
              key$=INKEY$(10)
            UNTIL key$=" " OR key$=CHR$(9) OR key$="q" OR key$="Q"
            IF key$=CHR$(9) menu%=TRUE
            IF key$="q" OR key$="Q" typingQuit%=TRUE
            PROChuntContinue
            IF NOT menu% AND NOT typingQuit% PROCkeyboardDraw(elapsed%,FALSE)
            REM Time spent reading feedback does not count as search time.
            active%=elapsed%:started%=TIME
          ENDIF
        ELSE
          PROCtypeTimed(key$,elapsed%)
          IF NOT typingQuit% AND NOT typingDone% PROCkeyboardDraw(elapsed%,FALSE)
        ENDIF
        drawTick%=TIME
      ELSE
        IF FNtypingElapsed(TIME,drawTick%)>=100 THEN
          PROCkeyboardStats(elapsed%):drawTick%=TIME
        ENDIF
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
      IF key$="r" OR key$="R" retry%=TRUE
      IF key$=" " THEN
        CASE stage% OF
          WHEN 3:exercise%=(exercise%+1) MOD 4
          WHEN 5:exercise%+=1
          WHEN 6:stage%=4
          OTHERWISE:stage%+=1
        ENDCASE
      ENDIF
    ENDIF
  ENDIF
UNTIL quit%
ON
ENDPROC

DEF PROCkeyboardLesson(stage%,exercise%)
LOCAL target$,pool$,i%,pick%
IF stage%<1 OR stage%>6 stage%=1
keyboardStage%=stage%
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
  WHEN 4
    target$="1! 4$ 5% 7& 9( 0)"
    IF FNkeyboardLayout(0)=2 target$="1! 4$ 5% 6& 8( 9)"
  WHEN 5
    REM Draw without replacement. Q must always be available to quit.
    pool$="ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789":target$=""
    FOR i%=1 TO 12
      pick%=RND(LEN(pool$))
      target$+=MID$(pool$,pick%,1)
      pool$=LEFT$(pool$,pick%-1)+MID$(pool$,pick%+1)
    NEXT
  WHEN 6:target$="aAAAa"
ENDCASE
PROCtypeReset(target$)
ENDPROC

DEF PROCtypeReset(target$)
typingTarget$=target$
typingGood%=0:typingErrors%=0
typingDone%=(LEN(target$)=0):typingQuit%=FALSE
typingMark%=0:typingLastTime%=0
keyboardLast$="":keyboardWrong%=FALSE:keyboardReview%=FALSE
ENDPROC

DEF PROChuntKey(key$,elapsed%)
IF LEN(key$)<>1 OR keyboardReview% OR typingDone% OR typingQuit% ENDPROC
IF ASC(key$)<32 OR ASC(key$)>126 ENDPROC
IF ASC(key$)>=97 AND ASC(key$)<=122 key$=FNkeyboardKey$(key$)
PROCtypeTimed(key$,elapsed%)
keyboardReview%=(NOT typingDone% AND NOT typingQuit%)
ENDPROC

DEF PROChuntContinue
keyboardReview%=FALSE:keyboardWrong%=FALSE:keyboardLast$=""
ENDPROC

DEF PROCtypeTimed(key$,elapsed%)
LOCAL before%
before%=typingGood%
PROCtypeKey(key$)
IF typingGood%>before% THEN
  typingLastTime%=elapsed%-typingMark%
  typingMark%=elapsed%
ENDIF
ENDPROC

DEF PROCtypeKey(key$)
IF LEN(key$)<>1 OR typingDone% OR typingQuit% THEN ENDPROC
IF key$="q" OR key$="Q" THEN typingQuit%=TRUE:ENDPROC
IF ASC(key$)<32 OR ASC(key$)>126 THEN ENDPROC
keyboardLast$=key$
keyboardWrong%=(key$<>MID$(typingTarget$,typingGood%+1,1))
IF NOT keyboardWrong% THEN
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

DEF FNtimeLabel$(ticks%)
=STR$(ticks% DIV 100)+"."+RIGHT$("0"+STR$(ticks% MOD 100),2)+"s"

DEF FNmeanTime
IF typingGood%=0 THEN =0
=INT(typingMark%/typingGood%+0.5)

DEF FNkeyboardLayout(change%)
PRIVATE selected%
selected%=(selected%+change%) MOD 3
=selected%

DEF PROCkeyboardLayoutChange
LOCAL layout%
layout%=FNkeyboardLayout(1)
ENDPROC

DEF FNlayoutName$
IF FNkeyboardLayout(0)=1 THEN ="US QWERTY"
IF FNkeyboardLayout(0)=2 THEN ="DE QWERTZ"
="UK QWERTY"

DEF FNkeyboardKey$(key$)
LOCAL position%,shifted$
IF LEN(key$)<>1 THEN =""
IF ASC(key$)>=97 AND ASC(key$)<=122 THEN =CHR$(ASC(key$)-32)
shifted$="!"+CHR$(34)+" $%^&*()"
IF FNkeyboardLayout(0)=1 shifted$="!@#$%^&*()"
IF FNkeyboardLayout(0)=2 THEN
  shifted$="!"+CHR$(34)+" $%&/()="
  IF key$=";" THEN =","
ENDIF
IF key$=" " THEN =" "
position%=INSTR(shifted$,key$)
IF position%>0 THEN =MID$("1234567890",position%,1)
=key$

DEF FNkeyboardShift(key$)
IF LEN(key$)<>1 THEN =FALSE
IF ASC(key$)>=65 AND ASC(key$)<=90 THEN =TRUE
IF ASC(key$)>=97 AND ASC(key$)<=122 THEN =FALSE
=(FNkeyboardKey$(key$)<>key$)

DEF FNkeyboardHint$(next$)
IF keyboardStage%=6 THEN
  CASE typingGood% OF
    WHEN 0:="With Caps Lock off, type a small a."
    WHEN 1:="Turn Caps Lock on. Type three As."
    WHEN 4:="Turn Caps Lock off. Type a small a."
    OTHERWISE:="Keep typing A without holding Shift."
  ENDCASE
ENDIF
IF next$=" " THEN ="Press the space bar between groups."
IF keyboardStage%=5 THEN
  IF keyboardReview% THEN ="Read your result. Press Space."
  ="Find the key. Either case is fine."
ENDIF
IF FNkeyboardShift(next$) THEN ="Hold Shift and press "+FNkeyboardKey$(next$)+" together."
IF keyboardStage%=2 THEN ="Release Shift for the small letter."
IF keyboardStage%=4 THEN ="Type the digit without Shift."
IF keyboardStage%=3 THEN ="Follow the line. Spaces count too."
="Caps Lock off. Type the teal key."

DEF FNkeyboardFeedback$(next$)
LOCAL message$
IF keyboardStage%=5 THEN
  IF NOT keyboardReview% THEN ="The key lights after your answer."
  IF NOT keyboardWrong% THEN ="Found "+keyboardLast$+" in "+FNtimeLabel$(typingLastTime%)+"."
  IF keyboardLast$=" " THEN ="Expected "+next$+". You pressed SPACE."
  ="Expected "+next$+". You pressed "+keyboardLast$+"."
ENDIF
IF keyboardLast$="" THEN ="Teal shows the key to press next."
IF keyboardWrong% THEN
  IF ASC(next$)>=97 AND ASC(next$)<=122 AND FNkeyboardKey$(next$)=keyboardLast$ THEN ="Try lower case. Check Caps Lock."
  IF next$=" " THEN ="A space is needed here."
  IF keyboardLast$=" " THEN ="You typed a space. Try "+next$+"."
  ="You typed "+keyboardLast$+". Try "+next$+"."
ENDIF
IF keyboardStage%=6 THEN
  IF FNkeyboardShift(keyboardLast$) THEN ="Received an upper-case letter."
  ="Received a lower-case letter."
ENDIF
IF keyboardLast$=" " THEN ="Space received. Keep going!"
message$="Matched "+keyboardLast$+"."
IF next$=" " THEN =message$+" Next is a space."
=message$+" Next is "+next$+"."

DEF PROCkeyboardMenu
CLS
COLOUR 2
PRINT TAB(1,0);"KEYBOARD         L layout   ";FNlayoutName$
COLOUR 1
PRINT TAB(1,2);"1  Find the keys     4  Symbols"
PRINT TAB(1,4);"2  Hold Shift        5  Timed hunt"
PRINT TAB(1,6);"3  Type a line       6  Caps Lock"
COLOUR 2
PRINT TAB(1,9);"Space starts at 1      Q quits"
COLOUR 1
PRINT TAB(1,10);"L cycles UK, US and German guides."
keyboardLast$="":keyboardWrong%=FALSE
keyboardStage%=0:typingGood%=0
PROCkeyboardDiagram("a")
COLOUR 1
PRINT TAB(1,28);"Choose a number to start a lesson."
PRINT TAB(1,30);"Tab returns here during practice."
ENDPROC

DEF PROCkeyboardDraw(elapsed%,finished%)
LOCAL heading$,next$,feedback$,action$
CLS
COLOUR 2
PRINT TAB(1,0);"KEYBOARD                    ";FNlayoutName$
COLOUR 1
CASE keyboardStage% OF
  WHEN 1:heading$="1 / FIND     Home row and digits"
  WHEN 2:heading$="2 / CASE     Shift for one letter"
  WHEN 3:heading$="3 / TYPE     Try a sentence"
  WHEN 4:heading$="4 / SYMBOLS  Two signs on one key"
  WHEN 5:heading$="5 / HUNT     Find twelve keys"
  WHEN 6:heading$="6 / LOCK     Capitals in a row"
ENDCASE
PRINT TAB(1,2);heading$
next$=MID$(typingTarget$,typingGood%+1,1)
IF keyboardReview% AND NOT keyboardWrong% next$=keyboardLast$
IF finished% THEN
  PRINT TAB(1,4);"Lesson complete. Check your results."
ELSE
  PRINT TAB(1,4);FNkeyboardHint$(next$)
ENDIF
IF keyboardStage%=5 AND NOT finished% THEN
  PRINT TAB(1,6);"Find    ";next$
  COLOUR 2
  PRINT TAB(1,7);"So far  ";LEFT$(typingTarget$,typingGood%)
ELSE
  PRINT TAB(1,6);typingTarget$
  COLOUR 2
  PRINT TAB(1,6);LEFT$(typingTarget$,typingGood%)
  IF NOT finished% PRINT TAB(1+typingGood%,7);"^"
ENDIF
PROCkeyboardStats(elapsed%)
IF keyboardStage%=5 AND NOT keyboardReview% next$=""
PROCkeyboardDiagram(next$)
COLOUR 1
IF finished% THEN
  action$="next lesson"
  IF keyboardStage%=3 action$="next sentence"
  IF keyboardStage%=5 action$="new keys"
  COLOUR 2
  PRINT TAB(1,28);"Space ";action$;"     R repeat"
  COLOUR 1
  PRINT TAB(1,30);"Tab lessons    Q quit"
ELSE
  feedback$=FNkeyboardFeedback$(next$)
  IF keyboardWrong% COLOUR 3
  PRINT TAB(1,28);feedback$
  COLOUR 1
  PRINT TAB(1,30);"Tab lessons    Q quit"
ENDIF
ENDPROC

DEF PROCkeyboardStats(elapsed%)
LOCAL last$,average$,row$
COLOUR 1
row$="Correct "+STR$(typingGood%)+"/"+STR$(LEN(typingTarget$))+"   Errors "+STR$(typingErrors%)+"   "+STR$(elapsed% DIV 100)+"s"
PRINT TAB(1,9);LEFT$(row$+STRING$(38," "),38)
IF keyboardStage%=5 THEN
  last$="--":average$="--"
  IF typingGood%>0 last$=FNtimeLabel$(typingLastTime%):average$=FNtimeLabel$(FNmeanTime)
  row$="Last "+last$+"     Average "+average$
ELSE
  row$="Accuracy "+STR$(INT(FNtypingAccuracy*100+0.5))+"%     "+STR$(INT(FNtypingRate(elapsed%)))+" chars/min"
ENDIF
PRINT TAB(1,10);LEFT$(row$+STRING$(38," "),38)
ENDPROC

DEF PROCkeyboardDiagram(next$)
LOCAL row%,i%,x%,y%,keys$,key$,expected$,colour%,last$,layout%
expected$=FNkeyboardKey$(next$):last$=FNkeyboardKey$(keyboardLast$)
layout%=FNkeyboardLayout(0)
FOR row%=0 TO 3
  CASE row% OF
    WHEN 0:keys$="1234567890-=":x%=64
    WHEN 1:keys$="QWERTYUIOP[]":x%=64
    WHEN 2:keys$="ASDFGHJKL;'":x%=112
    WHEN 3:keys$="ZXCVBNM,./":x%=208
  ENDCASE
  IF layout%=2 THEN
    CASE row% OF
      WHEN 0:keys$="1234567890"
      WHEN 1:keys$="QWERTZUIOP"
      WHEN 2:keys$="ASDFGHJKL"
      WHEN 3:keys$="YXCVBNM,.-"
    ENDCASE
  ENDIF
  y%=552-row%*92
  FOR i%=1 TO LEN(keys$)
    key$=MID$(keys$,i%,1):colour%=0
    IF keyboardWrong% AND key$=last$ colour%=3
    IF key$=expected$ colour%=2
    PROCkeyboardCap(x%+(i%-1)*96,y%,88,key$,colour%)
  NEXT
NEXT
colour%=0
IF FNkeyboardShift(next$) AND keyboardStage%<>6 AND keyboardStage%<>5 colour%=2
PROCkeyboardCap(64,184,224,"SHIFT",colour%)
colour%=0
IF keyboardStage%=6 AND (typingGood%=1 OR typingGood%=4) colour%=2
PROCkeyboardCap(296,184,224,"CAPS",colour%)
colour%=0
IF keyboardWrong% AND last$=" " colour%=3
IF next$=" " colour%=2
PROCkeyboardCap(528,184,456,"SPACE",colour%)
PROCkeyboardCap(992,184,224,"TAB",0)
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
