REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: farmer, fox, chicken, grain, with undo and optional hints.
PROCmain
END

DEF PROCmain
LOCAL key$
MODE 1
PROCriverPalette
PROCriverReset
riverGuided%=(Z%=&454C53 AND T%>0)
REPEAT
  PROCriverDraw
  REPEAT
    key$=INKEY$(10)
  UNTIL key$<>""
  PROCriverKey(key$)
UNTIL riverQuit%
ON
ENDPROC

DEF PROCriverKey(key$)
LOCAL cargo%,guided%,trace%
IF LEN(key$)<>1 ENDPROC
IF ASC(key$)>=97 AND ASC(key$)<=122 key$=CHR$(ASC(key$)-32)
CASE key$ OF
  WHEN "Q":riverQuit%=TRUE
  WHEN "H":PROCriverHint
  WHEN "T":riverTrace%=NOT riverTrace%
  WHEN "B"
    PROCriverCancel
    riverGuided%=NOT riverGuided%
  WHEN "X":PROCriverCancel
  WHEN "U"
    IF riverStage%>0 THEN PROCriverCancel ELSE PROCriverUndo
  WHEN "R"
    guided%=riverGuided%:trace%=riverTrace%
    PROCriverReset
    riverGuided%=guided%:riverTrace%=trace%
  WHEN " ",CHR$(13)
    IF riverStage%=1 THEN
      PROCriverDestination(1-bank%(0))
    ELSE
      IF riverStage%=2 THEN
        riverStage%=3
      ELSE
        IF riverStage%=3 THEN
          cargo%=riverAboard%
          PROCriverCancel
          PROCriverMove(cargo%)
        ENDIF
      ENDIF
    ENDIF
  WHEN "1",CHR$(136):PROCriverDestination(0)
  WHEN "2",CHR$(137):PROCriverDestination(1)
  OTHERWISE
    cargo%=INSTR("0FCG",key$)-1
    IF cargo%>=0 AND riverStatus%<2 THEN
      IF riverGuided% THEN PROCriverBoard(cargo%) ELSE PROCriverMove(cargo%)
    ENDIF
ENDCASE
ENDPROC

REM A preview never touches the banks or history until the landing.
DEF PROCriverCancel
riverStage%=0:riverAboard%=-1:riverPreview%=-1
riverHint$="":riverHintSteps%=0:riverHintCargo%=-1:riverFeedback$=""
ENDPROC

DEF PROCriverBoard(cargo%)
IF cargo%<0 OR cargo%>3 OR riverStatus%>=2 OR riverStage%=3 ENDPROC
PROCriverCancel
IF bank%(cargo%)<>bank%(0) THEN
  riverFeedback$="That passenger is on the other bank."
  ENDPROC
ENDIF
riverAboard%=cargo%:riverStage%=1:riverStatus%=1
riverPreview%=FNriverCrossing(FNriverState,cargo%)
ENDPROC

DEF PROCriverDestination(side%)
IF riverStage%<>1 ENDPROC
IF side%<0 OR side%>1 ENDPROC
IF side%=bank%(0) THEN
  riverFeedback$="Already here. Pick the opposite bank."
ELSE
  riverFeedback$="":riverStage%=2
ENDIF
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
riverTrace%=FALSE:riverGuided%=FALSE:riverQuit%=FALSE
PROCriverCancel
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

DEF FNriverCrossing(state%,cargo%)
LOCAL mask%
IF state%<0 OR state%>15 OR cargo%<0 OR cargo%>3 THEN =-1
mask%=0
IF cargo%=1 mask%=2
IF cargo%=2 mask%=4
IF cargo%=3 mask%=8
IF mask%>0 THEN
  IF (state% DIV mask%) MOD 2<>state% MOD 2 THEN =-1
ENDIF
=state% EOR 1 EOR mask%

DEF FNriverNext(state%,cargo%)
LOCAL next%
next%=FNriverCrossing(state%,cargo%)
IF next%<0 =-1
IF NOT FNriverSafeState(next%) THEN =-1
=next%

DEF PROCriverMove(cargo%)
LOCAL item%
IF riverStatus%=2 OR riverStatus%=3 THEN ENDPROC
PROCriverCancel
riverStatus%=0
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
PROCriverCancel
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
IF riverStage%=1 THEN ="1 Near / 2 Far / Space for opposite"
IF riverStage%=2 THEN
  IF FNriverSafeState(riverPreview%) THEN ="Safe. SPACE to cross, X to cancel."
  IF (riverPreview% DIV 2) MOD 2=(riverPreview% DIV 4) MOD 2 THEN ="Risk: fox eats chicken! SPACE / X"
  ="Risk: chicken eats grain! SPACE / X"
ENDIF
IF riverStage%=3 THEN ="Docked. SPACE to land, X to cancel."
IF riverStatus%=0 THEN ="Choose someone on the farmer's bank."
IF riverStatus%=2 THEN
  IF bank%(1)=bank%(2) THEN ="Fox and chicken alone! U undoes."
  ="Chicken and grain alone! U undoes."
ENDIF
IF riverStatus%=3 THEN
  IF riverMoves%=7 THEN ="SAFE ACROSS! A shortest solution."
  ="SAFE ACROSS! Can you do it in seven?"
ENDIF
IF riverGuided% THEN ="Board one passenger, or choose 0."
="Choose a passenger, or cross alone."

DEF FNriverBank$(state%,side%)
LOCAL item%,result$
result$=""
FOR item%=0 TO 3
  IF state% MOD 2=side% result$+=MID$("MFCG",item%+1,1)
  state%=state% DIV 2
NEXT
IF result$="" result$="-"
=result$

DEF PROCriverTrace
LOCAL before%,after%,label$
before%=FNriverState:after%=before%:label$="Now"
IF riverStage%>0 THEN
  after%=riverPreview%:label$="Plan"
ELSE
  IF riverHistoryCount%>0 before%=riverHistory%(riverHistoryCount%-1)
ENDIF
PRINT TAB(0,2);"Before   ";FNriverBank$(before%,0);TAB(18,2);"M=farmer";TAB(29,2);FNriverBank$(before%,1)
PRINT TAB(0,3);label$;TAB(9,3);FNriverBank$(after%,0);TAB(29,3);FNriverBank$(after%,1)
ENDPROC

DEF PROCriverDraw
LOCAL item%,x%,y%,wave%,side%

CLS
COLOUR 2:PRINT TAB(0,0);"RIVERGAME"
IF riverGuided% THEN
  PRINT TAB(11,0);"B Quick play"
ELSE
  PRINT TAB(11,0);"B Guided boat"
ENDIF
PRINT TAB(30,0);"T Trace"
COLOUR 3
IF riverTrace% THEN
  PROCriverTrace
ELSE
  PRINT TAB(0,2);"Fox + chicken / chicken + grain need"
  PRINT TAB(0,3);"the farmer nearby. Boat: one passenger."
ENDIF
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
  IF item%<>riverAboard% THEN
    x%=256+bank%(item%)*768:y%=732-(item%-1)*168
    PROCriverIcon(item%,x%,y%)
    COLOUR 3
    IF item%=1 THEN PRINT TAB(x% DIV 32-2,(1024-y%+64) DIV 32);"F FOX"
    IF item%=2 THEN PRINT TAB(x% DIV 32-4,(1024-y%+64) DIV 32);"C CHICKEN"
    IF item%=3 THEN PRINT TAB(x% DIV 32-3,(1024-y%+64) DIV 32);"G GRAIN"
  ENDIF
NEXT
side%=bank%(0)
IF riverStage%=3 side%=1-side%
x%=548+side%*184
GCOL 0,2
IF riverStage%>0 THEN
  REM The ferry changes sides, carrying the chosen icon.
  x%=544+side%*192
  MOVE x%-144,328:MOVE x%-118,284:PLOT 85,x%+118,284
  MOVE x%-144,328:MOVE x%+118,284:PLOT 85,x%+144,328
  IF riverAboard%>0 PROCriverIcon(riverAboard%,x%+54,382)
  x%-=88
ELSE
  MOVE x%-72,328:MOVE x%-44,288:PLOT 85,x%+44,288
  MOVE x%-72,328:MOVE x%+44,288:PLOT 85,x%+72,328
ENDIF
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
CASE riverStage% OF
  WHEN 1:PRINT TAB(0,25);"1 BOARD   ";FNriverPassenger$(riverAboard%);"   X cancel"
  WHEN 2:PRINT TAB(0,25);"2 CHECK   ";FNriverPassenger$(riverAboard%);"   Space sails"
  WHEN 3:PRINT TAB(0,25);"3 ARRIVE  ";FNriverPassenger$(riverAboard%);"   X cancel"
  OTHERWISE:PRINT TAB(0,25);"Crossings ";riverMoves%;"   Undo ";riverHistoryCount%;"   Goal 7"
ENDCASE
COLOUR 3
PRINT TAB(0,26);FNriverMessage$
IF riverHint$<>"" THEN COLOUR 2:PRINT TAB(0,27);riverHint$
COLOUR 3
IF riverStage%=3 THEN
  IF bank%(0)=0 THEN PRINT TAB(0,28);"Near -> Far" ELSE PRINT TAB(0,28);"Far -> Near"
ELSE
  PRINT TAB(0,28);"0 Alone  F Fox  C Chicken  G Grain"
ENDIF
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
