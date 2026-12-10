REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: farmer, fox, chicken, grain, with undo and optional hints.
PROCmain
END

DEF PROCmain
LOCAL key$,cargo%,quit%
MODE 1
PROCriverPalette
PROCriverReset
quit%=0
REPEAT
  PROCriverDraw
  REPEAT
    key$=INKEY$(10)
  UNTIL key$<>""
  IF key$="q" OR key$="Q" THEN quit%=-1
  IF key$="r" OR key$="R" THEN PROCriverReset
  IF key$="u" OR key$="U" THEN PROCriverUndo
  IF key$="h" OR key$="H" THEN PROCriverHint
  cargo%=-1
  IF key$="0" THEN cargo%=0
  IF key$="f" OR key$="F" THEN cargo%=1
  IF key$="c" OR key$="C" THEN cargo%=2
  IF key$="g" OR key$="G" THEN cargo%=3
  IF cargo%>=0 AND riverStatus%<>2 AND riverStatus%<>3 THEN PROCriverMove(cargo%)
UNTIL quit%
ENDPROC

DEF PROCriverPalette
OFF
COLOUR 0,13,28,40
COLOUR 1,47,124,112
COLOUR 2,245,185,83
COLOUR 3,242,238,215
COLOUR 3
ENDPROC

DEF PROCriverReset
PRIVATE riverAllocated%
LOCAL item%
IF NOT riverAllocated% THEN
  DIM bank%(3),riverHistory%(127),riverCargo%(127)
  DIM riverQueue%(15),riverSeen%(15),riverFirst%(15),riverDistance%(15)
  riverAllocated%=TRUE
ENDIF
FOR item%=0 TO 3
  bank%(item%)=0
NEXT
riverStatus%=1:riverMoves%=0:riverHistoryCount%=0
riverHintCargo%=-1:riverHintSteps%=0:riverHint$="":riverFeedback$=""
ENDPROC

DEF FNriverSafe
IF bank%(0)=bank%(2) THEN =-1
IF bank%(1)=bank%(2) OR bank%(2)=bank%(3) THEN =0
=-1

DEF FNriverWon
=(bank%(0)=1 AND bank%(1)=1 AND bank%(2)=1 AND bank%(3)=1)

DEF FNriverState
=bank%(0)+2*bank%(1)+4*bank%(2)+8*bank%(3)

DEF PROCriverState(state%)
LOCAL item%
FOR item%=0 TO 3
  bank%(item%)=state% MOD 2
  state%=state% DIV 2
NEXT
ENDPROC

DEF FNriverSafeState(state%)
LOCAL farmer%,fox%,chicken%,grain%
farmer%=state% MOD 2:fox%=(state% DIV 2) MOD 2
chicken%=(state% DIV 4) MOD 2:grain%=(state% DIV 8) MOD 2
IF farmer%=chicken% THEN =-1
=(fox%<>chicken% AND chicken%<>grain%)

DEF FNriverNext(state%,cargo%)
LOCAL mask%,next%
IF state%<0 OR state%>15 OR cargo%<0 OR cargo%>3 THEN =-1
mask%=0
IF cargo%=1 mask%=2
IF cargo%=2 mask%=4
IF cargo%=3 mask%=8
IF mask%>0 THEN
  IF (state% DIV mask%) MOD 2<>state% MOD 2 THEN =-1
ENDIF
next%=state% EOR 1 EOR mask%
IF NOT FNriverSafeState(next%) THEN =-1
=next%

DEF PROCriverMove(cargo%)
LOCAL item%
IF riverStatus%=2 OR riverStatus%=3 THEN ENDPROC
riverStatus%=0:riverFeedback$="":riverHint$="":riverHintCargo%=-1
IF cargo%<0 OR cargo%>3 THEN ENDPROC
IF cargo%>0 THEN
  IF bank%(cargo%)<>bank%(0) THEN ENDPROC
ENDIF
REM Keep the most recent 128 crossings; long experiments remain bounded.
IF riverHistoryCount%=128 THEN
  FOR item%=1 TO 127
    riverHistory%(item%-1)=riverHistory%(item%)
    riverCargo%(item%-1)=riverCargo%(item%)
  NEXT
  riverHistoryCount%=127
ENDIF
riverHistory%(riverHistoryCount%)=FNriverState
riverCargo%(riverHistoryCount%)=cargo%
riverHistoryCount%+=1
bank%(0)=1-bank%(0)
IF cargo%>0 THEN bank%(cargo%)=bank%(0)
riverMoves%+=1:riverStatus%=1
IF NOT FNriverSafe THEN riverStatus%=2
IF FNriverWon THEN riverStatus%=3
ENDPROC

DEF PROCriverUndo
riverHint$="":riverHintCargo%=-1
IF riverHistoryCount%=0 THEN riverFeedback$="No crossings to undo yet.":ENDPROC
riverHistoryCount%-=1
PROCriverState(riverHistory%(riverHistoryCount%))
riverMoves%-=1:riverStatus%=1
riverFeedback$="Crossing undone. Try another passenger."
ENDPROC

DEF PROCriverHint
LOCAL state%,head%,tail%,current%,cargo%,next%,item%
riverHintCargo%=-1:riverHintSteps%=0:riverFeedback$=""
IF riverStatus%=2 THEN riverHint$="U undoes the unsafe crossing.":ENDPROC
IF FNriverWon THEN riverHint$="Seven crossings is the shortest route.":ENDPROC
FOR item%=0 TO 15
  riverSeen%(item%)=0:riverFirst%(item%)=-1:riverDistance%(item%)=0
NEXT
state%=FNriverState
riverQueue%(0)=state%:riverSeen%(state%)=1:head%=0:tail%=1
REM Breadth-first search reveals only the next safe move, never plays it.
WHILE head%<tail% AND riverHintCargo%<0
  current%=riverQueue%(head%):head%+=1
  IF current%=15 THEN
    riverHintCargo%=riverFirst%(current%):riverHintSteps%=riverDistance%(current%)
  ELSE
    FOR cargo%=0 TO 3
      next%=FNriverNext(current%,cargo%)
      IF next%>=0 THEN
        IF riverSeen%(next%)=0 AND tail%<16 THEN
          riverSeen%(next%)=1:riverQueue%(tail%)=next%:tail%+=1
          riverDistance%(next%)=riverDistance%(current%)+1
          riverFirst%(next%)=riverFirst%(current%)
          IF current%=state% riverFirst%(next%)=cargo%
        ENDIF
      ENDIF
    NEXT
  ENDIF
ENDWHILE
riverHint$="Hint: "+FNriverPassenger$(riverHintCargo%)+"; "+STR$(riverHintSteps%)+" crossings left."
ENDPROC

DEF FNriverPassenger$(cargo%)
IF cargo%=0 THEN ="0 alone"
IF cargo%=1 THEN ="F fox"
IF cargo%=2 THEN ="C chicken"
IF cargo%=3 THEN ="G grain"
="no safe move"

DEF FNriverTrail$
LOCAL item%,first%,result$
result$="Recent: "
first%=riverHistoryCount%-7
IF first%<0 first%=0
IF riverHistoryCount%=0 THEN =result$+"your crossings appear here"
FOR item%=first% TO riverHistoryCount%-1
  result$+=MID$("0FCG",riverCargo%(item%)+1,1)
  IF riverHistory%(item%) MOD 2=0 THEN result$+="> " ELSE result$+="< "
NEXT
=result$

DEF FNriverMessage$
IF riverFeedback$<>"" THEN =riverFeedback$
IF riverStatus%=0 THEN ="Choose someone on the farmer's bank."
IF riverStatus%=2 THEN
  IF bank%(1)=bank%(2) THEN ="Fox and chicken alone! U undoes."
  ="Chicken and grain alone! U undoes."
ENDIF
IF riverStatus%=3 THEN
  IF riverMoves%=7 THEN ="SAFE ACROSS! A shortest solution."
  ="SAFE ACROSS! Can you do it in seven?"
ENDIF
="Choose a passenger, or cross alone."

DEF PROCriverDraw
LOCAL item%,x%,y%,wave%
CLS
COLOUR 2:PRINT TAB(0,0);"R I V E R G A M E    plan each crossing"
COLOUR 3
PRINT TAB(0,2);"Fox + chicken / chicken + grain need"
PRINT TAB(0,3);"the farmer nearby. Boat: one passenger."
PRINT TAB(3,5);"NEAR BANK":PRINT TAB(28,5);"FAR BANK"
GCOL 0,1
RECTANGLE FILL 48,256,416,560
RECTANGLE FILL 816,256,416,560
GCOL 0,2
MOVE 464,256:DRAW 464,816:MOVE 816,256:DRAW 816,816
GCOL 0,1
FOR wave%=0 TO 9
  y%=288+wave%*48
  MOVE 500,y%:DRAW 532,y%+8:DRAW 564,y%
  MOVE 696,y%+24:DRAW 728,y%+32:DRAW 760,y%+24
NEXT
FOR item%=1 TO 3
  x%=256+bank%(item%)*768:y%=732-(item%-1)*168
  PROCriverIcon(item%,x%,y%)
  COLOUR 3
  IF item%=1 THEN PRINT TAB(x% DIV 32-2,(1024-y%+64) DIV 32);"F FOX"
  IF item%=2 THEN PRINT TAB(x% DIV 32-4,(1024-y%+64) DIV 32);"C CHICKEN"
  IF item%=3 THEN PRINT TAB(x% DIV 32-3,(1024-y%+64) DIV 32);"G GRAIN"
NEXT
x%=548+bank%(0)*184
GCOL 0,2
MOVE x%-72,328:MOVE x%-44,288:PLOT 85,x%+44,288
MOVE x%-72,328:MOVE x%+44,288:PLOT 85,x%+72,328
GCOL 0,3
CIRCLE FILL x%,408,16
RECTANGLE FILL x%-8,344,16,48
MOVE x%-40,368:DRAW x%+40,368
MOVE x%,344:DRAW x%-24,324:MOVE x%,344:DRAW x%+24,324
GCOL 0,2
IF bank%(0)=0 THEN
  MOVE 568,796:DRAW 712,796:DRAW 688,820:MOVE 712,796:DRAW 688,772
ELSE
  MOVE 712,796:DRAW 568,796:DRAW 592,820:MOVE 568,796:DRAW 592,772
ENDIF
COLOUR 2
PRINT TAB(0,25);"Crossings ";riverMoves%;"   Undo ";riverHistoryCount%;"   Goal 7"
COLOUR 3
PRINT TAB(0,26);FNriverMessage$
IF riverHint$<>"" THEN COLOUR 2:PRINT TAB(0,27);riverHint$
COLOUR 3
PRINT TAB(0,28);"0 Alone  F Fox  C Chicken  G Grain"
PRINT TAB(0,29);"U Undo   H Hint   R Restart   Q Quit"
COLOUR 2:PRINT TAB(0,30);FNriverTrail$
ENDPROC

DEF PROCriverIcon(item%,x%,y%)
LOCAL side%,offset%
GCOL 0,2
IF item%=1 THEN
  RECTANGLE FILL x%-44,y%-12,88,36
  MOVE x%-52,y%:MOVE x%-100,y%+36:PLOT 85,x%-84,y%-12
  MOVE x%+28,y%+20:MOVE x%+52,y%+60:PLOT 85,x%+68,y%+20
  MOVE x%+44,y%+20:MOVE x%+84,y%:PLOT 85,x%+44,y%-12
  RECTANGLE FILL x%-32,y%-36,12,28:RECTANGLE FILL x%+24,y%-36,12,28
  GCOL 0,0:CIRCLE FILL x%+56,y%+20,4
ENDIF
IF item%=2 THEN
  GCOL 0,3
  CIRCLE FILL x%,y%,32:CIRCLE FILL x%+28,y%+32,20
  MOVE x%-20,y%+8:MOVE x%-64,y%+32:PLOT 85,x%-36,y%-12
  GCOL 0,2
  MOVE x%+44,y%+36:MOVE x%+68,y%+28:PLOT 85,x%+44,y%+20
  MOVE x%-12,y%-28:DRAW x%-12,y%-48:DRAW x%-24,y%-48
  MOVE x%+12,y%-28:DRAW x%+12,y%-48:DRAW x%+24,y%-48
  GCOL 0,0:CIRCLE FILL x%+32,y%+36,4
ENDIF
IF item%=3 THEN
  FOR side%=-1 TO 1
    offset%=side%*32
    MOVE x%+offset%,y%-44:DRAW x%+offset%,y%+48
    MOVE x%+offset%,y%+8:DRAW x%+offset%-20,y%+28
    MOVE x%+offset%,y%+16:DRAW x%+offset%+20,y%+36
    MOVE x%+offset%,y%+32:DRAW x%+offset%-16,y%+48
    MOVE x%+offset%,y%+40:DRAW x%+offset%+16,y%+56
  NEXT
  GCOL 0,3:RECTANGLE FILL x%-48,y%-24,96,8
ENDIF
ENDPROC
