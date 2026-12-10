REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a playable keyboard and a retained musical sketchbook.
PROCmain
END

DEF PROCmain
LOCAL key$
MODE 1
OFF
COLOUR 0,245,240,222
COLOUR 1,26,32,45
COLOUR 2,35,135,130
COLOUR 3,215,95,40
COLOUR 128
COLOUR 1
PROCpianoInit
IF Z%=&454C53 AND T%=3 pianoWide%=TRUE
PROCpianoDraw(-1)
REPEAT
  key$=INKEY$(1)
  PROCpianoAction(key$)
  IF pianoPlaying% PROCpianoPlayAt(TIME)
  PROCpianoSound
  IF pianoChanged% PROCpianoDraw(pianoLast%)
UNTIL pianoQuit%
SOUND OFF
ON
ENDPROC

DEF PROCpianoSound
REM Flush the piano voice to silence without closing/reopening the mixer.
IF pianoSilence% AND pianoSoundPitch%<0 SOUND 17,0,0,1
IF pianoSoundPitch%>=0 SOUND 17,-12,pianoSoundPitch%,FNpianoDuration
ENDPROC

DEF PROCpianoInit
DIM pianoNotes%(23),pianoOctaves%(23),pianoLengths%(23)
pianoWide%=FALSE:pianoHelp%=FALSE:pianoLength%=1:pianoUnits%=1
pianoOctave%=4:pianoPrint%=TRUE:pianoTempo%=150
pianoQuit%=FALSE:pianoChanged%=TRUE
PROCpianoClear
ENDPROC

DEF PROCpianoClear
pianoCount%=0:pianoDropped%=0
pianoLast%=-1:pianoLastOctave%=pianoOctave%:pianoLastRest%=FALSE
pianoPlaying%=FALSE:pianoPlayIndex%=0:pianoActive%=-1
pianoSoundPitch%=-1:pianoChanged%=TRUE:pianoSilence%=TRUE
pianoClockStarted%=FALSE
ENDPROC

DEF PROCpianoAction(key$)
LOCAL note%,code%
pianoChanged%=FALSE:pianoSoundPitch%=-1:pianoSilence%=FALSE
IF LEN(key$)<>1 ENDPROC
key$=FNpianoUpper$(key$):code%=ASC(key$)
IF key$="Q" pianoQuit%=TRUE:pianoPlaying%=FALSE:pianoSilence%=TRUE:ENDPROC
IF pianoHelp% pianoHelp%=FALSE:pianoChanged%=TRUE:ENDPROC
IF key$="?" THEN
  pianoHelp%=TRUE:pianoChanged%=TRUE:pianoSilence%=TRUE:pianoPlaying%=FALSE
  ENDPROC
ENDIF
IF code%=9 THEN
  pianoWide%=NOT pianoWide%:pianoChanged%=TRUE
  IF pianoWide% AND pianoOctave%<4 pianoOctave%=4
  ENDPROC
ENDIF
IF key$="[" OR code%=136 OR code%=138 PROCpianoOctave(-1)
IF key$="]" OR code%=137 OR code%=139 PROCpianoOctave(1)
IF key$="+" OR key$="=" PROCpianoTempo(10)
IF key$="-" PROCpianoTempo(-10)
IF key$="8" OR key$="4" OR key$="2" pianoLength%=8 DIV VAL(key$):pianoChanged%=TRUE
IF code%=8 OR code%=127 PROCpianoUndo:ENDPROC
IF key$="0" PROCpianoClear:ENDPROC
IF key$=" " THEN
  pianoPlaying%=FALSE:pianoActive%=-1:pianoSilence%=TRUE
  pianoLast%=-1:pianoLastRest%=TRUE:pianoUnits%=pianoLength%
  PROCpianoStore(-1)
  pianoChanged%=TRUE
  ENDPROC
ENDIF
IF pianoWide% THEN
  IF key$="O" OR key$="P" pianoPrint%=(key$="P"):pianoChanged%=TRUE:ENDPROC
  note%=INSTR("ZSXCFVGBNJMK,L./:",key$)
  IF note%>0 PROCpianoStrike(note%-4):ENDPROC
ELSE
  IF key$="N" pianoPrint%=NOT pianoPrint%:pianoChanged%=TRUE:ENDPROC
  IF key$="Z" PROCpianoUndo:ENDPROC
  IF key$="C" PROCpianoClear:ENDPROC
  note%=FNpianoIndex(key$)
  IF note%>=0 PROCpianoStrike(note%):ENDPROC
ENDIF
IF key$="P" OR code%=13 THEN
  IF pianoPlaying% THEN
    pianoPlaying%=FALSE:pianoActive%=-1
  ELSE
    PROCpianoPlayStart
  ENDIF
  pianoChanged%=TRUE:pianoSilence%=TRUE
ENDIF
ENDPROC

DEF PROCpianoStrike(note%)
LOCAL octave%
octave%=pianoOctave%
IF note%<0 note%+=12:octave%-=1
IF note%>12 note%-=12:octave%+=1
pianoPlaying%=FALSE:pianoActive%=-1:pianoSilence%=TRUE
pianoLastRest%=FALSE:pianoUnits%=pianoLength%
pianoLast%=note%:pianoLastOctave%=octave%
pianoSoundPitch%=FNpianoPitchAt(note%,octave%)
PROCpianoStoreAt(note%,octave%)
pianoChanged%=TRUE
ENDPROC

DEF PROCpianoOctave(change%)
pianoOctave%=pianoOctave%+change%
IF pianoOctave%<3 pianoOctave%=3
IF pianoWide% AND pianoOctave%<4 pianoOctave%=4
IF pianoOctave%>7 pianoOctave%=7
pianoChanged%=TRUE
ENDPROC

DEF PROCpianoTempo(change%)
pianoTempo%+=change%
IF pianoTempo%<40 pianoTempo%=40
IF pianoTempo%>240 pianoTempo%=240
pianoChanged%=TRUE
ENDPROC

DEF FNpianoTicks
REM TIME uses centiseconds: an eighth note is 3000 / beats per minute.
=3000*pianoUnits%/pianoTempo%

DEF FNpianoDuration
REM SOUND lasts in 1/20-second units. Round upward; the next grid boundary
REM flushes this voice, so adjacent notes and rests keep the exact grid.
=-INT(-600*pianoUnits%/pianoTempo%)

DEF PROCpianoUndo
pianoPlaying%=FALSE:pianoSilence%=TRUE:pianoActive%=-1
IF pianoCount%>0 pianoCount%-=1
pianoLast%=-1:pianoLastRest%=FALSE
IF pianoCount%>0 THEN
  pianoActive%=pianoCount%-1
  pianoLast%=pianoNotes%(pianoActive%)
  pianoLastOctave%=pianoOctaves%(pianoActive%)
  pianoLastRest%=(pianoLast%=-1)
  pianoUnits%=pianoLengths%(pianoActive%)
ENDIF
pianoChanged%=TRUE
ENDPROC

DEF PROCpianoRecord(note%)
IF note%<0 OR note%>12 ENDPROC
PROCpianoStore(note%)
ENDPROC

DEF PROCpianoStore(note%)
PROCpianoStoreAt(note%,pianoOctave%)
ENDPROC

DEF PROCpianoStoreAt(note%,octave%)
LOCAL i%
IF NOT pianoPrint% OR note%< -1 OR note%>12 ENDPROC
REM -1 is a silent rest. Every entry keeps its recorded length and octave.
REM Keep the latest 24 slots. Octaves travel with notes during a scroll.
IF pianoCount%=24 THEN
  FOR i%=0 TO 22
    pianoNotes%(i%)=pianoNotes%(i%+1)
    pianoOctaves%(i%)=pianoOctaves%(i%+1)
    pianoLengths%(i%)=pianoLengths%(i%+1)
  NEXT
  pianoCount%=23:pianoDropped%+=1
ENDIF
pianoNotes%(pianoCount%)=note%
pianoOctaves%(pianoCount%)=octave%
pianoLengths%(pianoCount%)=pianoLength%
pianoActive%=pianoCount%:pianoCount%+=1
ENDPROC

DEF PROCpianoPlayStart
pianoPlaying%=(pianoCount%>0)
pianoPlayIndex%=0:pianoActive%=-1:pianoSoundPitch%=-1
pianoClockStarted%=FALSE:pianoSilence%=TRUE
ENDPROC

DEF PROCpianoPlayAt(now%)
LOCAL elapsed
pianoSoundPitch%=-1:pianoSilence%=FALSE
IF NOT pianoPlaying% ENDPROC
IF NOT pianoClockStarted% THEN
  pianoStartTick%=now%:pianoNextTick=0:pianoClockStarted%=TRUE
ENDIF
elapsed=FNpianoElapsed(now%,pianoStartTick%)
IF elapsed>=pianoNextTick THEN
  REM A stalled window slows the tune instead of firing a backlog of notes.
  IF elapsed-pianoNextTick>FNpianoTicks pianoNextTick=elapsed
  PROCpianoPlayStep
  REM Keep fractional ticks: 240 BPM alternates 12/13cs, without drift.
  pianoNextTick+=FNpianoTicks
ENDIF
ENDPROC

DEF PROCpianoPlayStep
pianoSoundPitch%=-1
IF NOT pianoPlaying% ENDPROC
IF pianoPlayIndex%>=pianoCount% THEN
  pianoPlaying%=FALSE:pianoActive%=-1:pianoSilence%=TRUE:pianoChanged%=TRUE
  ENDPROC
ENDIF
pianoActive%=pianoPlayIndex%
pianoUnits%=pianoLengths%(pianoPlayIndex%)
pianoLast%=pianoNotes%(pianoPlayIndex%)
pianoLastOctave%=pianoOctaves%(pianoPlayIndex%)
pianoLastRest%=(pianoLast%=-1):pianoSilence%=TRUE
pianoSoundPitch%=FNpianoPitchAt(pianoLast%,pianoLastOctave%)
pianoPlayIndex%+=1:pianoChanged%=TRUE
ENDPROC

DEF FNpianoElapsed(now%,then%)
LOCAL elapsed
elapsed=now%-then%
IF elapsed<0 elapsed+=4294967296
=elapsed

DEF FNpianoIndex(key$)
LOCAL position%
IF LEN(key$)<>1 =-1
key$=FNpianoUpper$(key$)
position%=INSTR("AWSEDFTGYHUJK",key$)
IF position%=0 =-1
=position%-1

DEF FNpianoPitch(index%)
=FNpianoPitchAt(index%,4)

DEF FNpianoPitchAt(index%,octave%)
IF octave%=8 AND index%=1 =249
IF index%<0 OR index%>12 OR octave%<3 OR octave%>7 =-1
REM BBC SOUND pitch 53 is middle C; each semitone spans four pitch units.
=53+(octave%-4)*48+4*index%

DEF FNpianoName$(index%)
IF index%<0 OR index%>12 =""
=MID$("C C#D D#E F F#G G#A A#B C ",index%*2+1,2)

DEF FNpianoLabel$(index%,octave%)
LOCAL name$
name$=FNpianoName$(index%)
IF name$="" =""
IF RIGHT$(name$,1)=" " name$=LEFT$(name$,1)
IF index%=12 octave%+=1
=name$+STR$(octave%)

DEF FNpianoStep(index%)
IF index%<0 OR index%>12 =-1
=VAL(MID$("0011233445567",index%+1,1))

DEF FNpianoBlack(index%)
IF index%<0 OR index%>12 =FALSE
=(index%=1 OR index%=3 OR index%=6 OR index%=8 OR index%=10)

DEF PROCpianoDraw(note%)
LOCAL i%,row%,x%,y%,step%,white%,index%,name$,state$
CLS
COLOUR 1
IF pianoHelp% PROCpianoGuide:ENDPROC
IF pianoWide% THEN
  PRINT TAB(0,0);"P I A N O     Electron     Tab switch"
  PRINT TAB(0,2);"Up/Down octave  +/- tempo  P on O off"
  PRINT TAB(0,3);"Return play/stop  Space rest  0 clear"
ELSE
  PRINT TAB(0,0);"P I A N O     Studio       Tab switch"
  PRINT TAB(0,2);"[ ] octave  +/- tempo  N print on/off"
  PRINT TAB(0,3);"P play/stop  Space rest  Z undo  C wipe"
ENDIF
PRINT TAB(0,4);"2/4/8 length  Backspace undo  ? help"
state$="OFF"
IF pianoPrint% state$="ON"
PRINT TAB(0,6);"C";pianoOctave%;"  ";pianoTempo%;" BPM  Print ";state$;"  ";pianoCount%;"/24  1/";8 DIV pianoLength%
FOR row%=0 TO 1
  FOR i%=0 TO 4
    GCOL 0,1
    LINE 48,682-row%*200+i%*24,1232,682-row%*200+i%*24
  NEXT
NEXT
IF pianoCount%>0 THEN
  FOR i%=0 TO pianoCount%-1
    x%=80+(i% MOD 12)*96:y%=658-(i% DIV 12)*200
    pianoDrawUnits%=pianoLengths%(i%)
    PROCpianoScoreNote(pianoNotes%(i%),pianoOctaves%(i%),x%,y%,i%=pianoActive%)
  NEXT
ENDIF
IF pianoCount%=0 THEN
  COLOUR 2
  PRINT TAB(3,10);"Play notes or SPACE for a rest."
  PRINT TAB(3,17);"Return plays. Backspace removes."
ENDIF
IF pianoWide% THEN
  PROCpianoKeys("ZXCVBNM,./","S FG JKL :",note%)
  name$="C is the root. Z and X reach below it."
ELSE
  PROCpianoKeys("ASDFGHJK","WE TYU  ",note%)
  name$="A W S E D F T G Y H U J K : play notes"
ENDIF
IF note%>=0 name$="Note "+FNpianoLabel$(note%,pianoLastOctave%)+"   Pitch "+STR$(FNpianoPitchAt(note%,pianoLastOctave%))
IF pianoLastRest% name$="REST   1/"+STR$(8 DIV pianoUnits%)
IF pianoPlaying% name$="Playing "+STR$(pianoPlayIndex%)+"/"+STR$(pianoCount%)+"  "+STR$(pianoTempo%)+" BPM  Return stops"
PRINT TAB(0,30);name$
PRINT TAB(0,31);"Digits show octave.         Q finish";
ENDPROC

DEF PROCpianoKeys(white$,black$,note%)
LOCAL i%,x%,width%,start%,offset%,which%,letter$
width%=128:start%=128:offset%=0
IF pianoWide% width%=112:start%=80:offset%=-3
FOR i%=1 TO LEN(white$)
  x%=start%+(i%-1)*width%
  GCOL 0,1:RECTANGLE x%,100,width%-4,264
  VDU 5:MOVE x%+width%/2-16,136
  PRINT MID$(white$,i%,1);
  VDU 4
NEXT
which%=-100
IF note%>=0 which%=note%+(pianoLastOctave%-pianoOctave%)*12
FOR i%=1 TO LEN(white$)
  x%=start%+(i%-1)*width%
  IF offset%=which% GCOL 0,3:CIRCLE FILL x%+width%/2,178,18
  offset%+=1
  letter$=MID$(black$,i%,1)
  IF letter$<>" " THEN
    GCOL 0,1:RECTANGLE FILL x%+width%-38,228,72,136
    GCOL 0,0
    VDU 5:MOVE x%+width%-16,286:PRINT letter$;:VDU 4
    IF offset%=which% GCOL 0,3:CIRCLE FILL x%+width%-2,324,17
    offset%+=1
  ENDIF
NEXT
ENDPROC

DEF PROCpianoGuide
COLOUR 2
PRINT TAB(1,1);"ONE TUNE, TWO KEYBOARDS"
COLOUR 1
PRINT TAB(1,4);"Tab switches layouts, keeps the score."
PRINT TAB(1,6);"Studio     A S D F G H J K"
PRINT TAB(1,7);"Electron   C V B N M , . /"
PRINT TAB(1,9);"Both rows play a C scale. Try them!"
PRINT TAB(1,10);"The dark keys add sharps in between."
PRINT TAB(1,12);"Up/down shifts the next notes by an"
PRINT TAB(1,13);"octave. Each digit marks its octave."
COLOUR 2
PRINT TAB(1,16);"MAKE A RHYTHM"
COLOUR 1
PRINT TAB(1,18);"8 eighth   4 quarter   2 half note"
PRINT TAB(1,19);"Space adds a rest of the same length."
PRINT TAB(1,21);"Try 8 A S 4 D 2 G in Studio."
PRINT TAB(1,22);"Return plays or stops. +/- sets BPM."
PRINT TAB(1,24);"Only the latest 24 slots stay."
PRINT TAB(1,25);"Print off plays without recording."
COLOUR 2
PRINT TAB(1,28);"Any key back   Q finish"
ENDPROC

DEF PROCpianoScoreNote(note%,octave%,x%,base%,active%)
LOCAL y%,step%,colour%
IF note%< -1 OR note%>12 ENDPROC
colour%=1
IF active% colour%=3
GCOL 0,colour%
IF active% AND pianoPlaying% RECTANGLE x%-40,base%-48,80,176
IF note%=-1 THEN
  CIRCLE FILL x%+10,base%+60,8
  LINE x%+16,base%+60,x%-4,base%+12
  LINE x%-4,base%+12,x%-12,base%+8
  VDU 5:MOVE x%-24,base%-30:PRINT "-";8 DIV pianoDrawUnits%;:VDU 4
  ENDPROC
ENDIF
step%=FNpianoStep(note%):y%=base%+step%*12
IF step%<2 LINE x%-24,base%,x%+24,base%
IF pianoDrawUnits%=4 THEN CIRCLE x%,y%,12 ELSE CIRCLE FILL x%,y%,12
LINE x%+12,y%,x%+12,y%+48
IF pianoDrawUnits%=1 THEN
  LINE x%+12,y%+48,x%+28,y%+36
  LINE x%+28,y%+36,x%+24,y%+20
ENDIF
IF FNpianoBlack(note%) THEN
  LINE x%-28,y%-16,x%-28,y%+16
  LINE x%-40,y%-16,x%-40,y%+16
  LINE x%-46,y%-5,x%-22,y%-5
  LINE x%-46,y%+7,x%-22,y%+7
ENDIF
IF note%=12 octave%+=1
VDU 5
MOVE x%-12,base%-30
PRINT STR$(octave%);
VDU 4
ENDPROC

DEF PROCpianoNote(note%)
pianoDrawUnits%=1
PROCpianoScoreNote(note%,pianoOctave%,608,658,TRUE)
ENDPROC

DEF FNpianoUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
