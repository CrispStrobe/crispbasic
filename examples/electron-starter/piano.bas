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
DIM pianoNotes%(23),pianoOctaves%(23)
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
IF key$="Q" pianoQuit%=TRUE:pianoPlaying%=FALSE:pianoSilence%=TRUE
IF key$="[" OR code%=136 PROCpianoOctave(-1)
IF key$="]" OR code%=137 PROCpianoOctave(1)
IF key$="N" pianoPrint%=NOT pianoPrint%:pianoChanged%=TRUE
IF key$="+" OR key$="=" PROCpianoTempo(10)
IF key$="-" PROCpianoTempo(-10)
IF key$="Z" OR code%=8 OR code%=127 PROCpianoUndo
IF key$=" " THEN
  pianoPlaying%=FALSE:pianoActive%=-1:pianoSilence%=TRUE
  pianoLast%=-1:pianoLastRest%=TRUE
  PROCpianoStore(-1)
  pianoChanged%=TRUE
ENDIF
IF key$="C" PROCpianoClear
IF key$="P" THEN
  IF pianoPlaying% THEN
    pianoPlaying%=FALSE:pianoActive%=-1
  ELSE
    PROCpianoPlayStart
  ENDIF
  pianoChanged%=TRUE:pianoSilence%=TRUE
ENDIF
note%=FNpianoIndex(key$)
IF note%>=0 THEN
  pianoPlaying%=FALSE:pianoActive%=-1:pianoSilence%=TRUE
  pianoLastRest%=FALSE
  pianoLast%=note%:pianoLastOctave%=pianoOctave%
  pianoSoundPitch%=FNpianoPitchAt(note%,pianoOctave%)
  PROCpianoRecord(note%)
  pianoChanged%=TRUE
ENDIF
ENDPROC

DEF PROCpianoOctave(change%)
pianoOctave%=pianoOctave%+change%
IF pianoOctave%<3 pianoOctave%=3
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
=3000/pianoTempo%

DEF FNpianoDuration
REM SOUND lasts in 1/20-second units. Round upward; the next grid boundary
REM flushes this voice, so adjacent notes and rests keep the exact grid.
=-INT(-600/pianoTempo%)

DEF PROCpianoUndo
pianoPlaying%=FALSE:pianoSilence%=TRUE:pianoActive%=-1
IF pianoCount%>0 pianoCount%-=1
pianoLast%=-1:pianoLastRest%=FALSE
IF pianoCount%>0 THEN
  pianoActive%=pianoCount%-1
  pianoLast%=pianoNotes%(pianoActive%)
  pianoLastOctave%=pianoOctaves%(pianoActive%)
  pianoLastRest%=(pianoLast%=-1)
ENDIF
pianoChanged%=TRUE
ENDPROC

DEF PROCpianoRecord(note%)
IF note%<0 OR note%>12 ENDPROC
PROCpianoStore(note%)
ENDPROC

DEF PROCpianoStore(note%)
LOCAL i%
IF NOT pianoPrint% OR note%< -1 OR note%>12 ENDPROC
REM -1 is a silent eighth-note rest. Every entry keeps its recorded octave.
REM Keep the latest 24 slots. Octaves travel with notes during a scroll.
IF pianoCount%=24 THEN
  FOR i%=0 TO 22
    pianoNotes%(i%)=pianoNotes%(i%+1)
    pianoOctaves%(i%)=pianoOctaves%(i%+1)
  NEXT
  pianoCount%=23:pianoDropped%+=1
ENDIF
pianoNotes%(pianoCount%)=note%
pianoOctaves%(pianoCount%)=pianoOctave%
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
PRINT TAB(0,0);"P I A N O          a musical sketchbook"
PRINT TAB(0,2);"[ ] octave  +/- tempo  N print on/off"
PRINT TAB(0,3);"P play/stop  SPACE rest  Z undo"
PRINT TAB(0,4);"C clear  Q quit  Each slot: 1/8 note"
state$="OFF"
IF pianoPrint% state$="ON"
PRINT TAB(0,6);"Oct ";pianoOctave%;"  ";pianoTempo%;" BPM  Print ";state$;"  ";pianoCount%;"/24"
FOR row%=0 TO 1
  FOR i%=0 TO 4
    GCOL 0,1
    LINE 48,682-row%*200+i%*24,1232,682-row%*200+i%*24
  NEXT
NEXT
IF pianoCount%>0 THEN
  FOR i%=0 TO pianoCount%-1
    x%=80+(i% MOD 12)*96:y%=658-(i% DIV 12)*200
    PROCpianoScoreNote(pianoNotes%(i%),pianoOctaves%(i%),x%,y%,i%=pianoActive%)
  NEXT
ENDIF
IF pianoCount%=0 THEN
  COLOUR 2
  PRINT TAB(3,10);"Play notes or SPACE for a rest."
  PRINT TAB(3,17);"P plays; Z removes the last slot."
ENDIF
FOR white%=0 TO 7
  x%=128+white%*128
  GCOL 0,0:RECTANGLE FILL x%,100,124,264
  GCOL 0,1:RECTANGLE x%,100,124,264
NEXT
FOR index%=0 TO 12
  step%=FNpianoStep(index%):x%=128+step%*128
  IF FNpianoBlack(index%) GCOL 0,1:RECTANGLE FILL x%+80,228,80,136
NEXT
FOR index%=0 TO 12
  step%=FNpianoStep(index%):x%=128+step%*128:y%=144
  IF FNpianoBlack(index%) x%=x%+60:y%=276
  IF note%=index% GCOL 0,3:CIRCLE FILL x%+60,y%,18
NEXT
COLOUR 1
PRINT TAB(5,28);"A   S   D   F   G   H   J   K"
COLOUR 0:COLOUR 129
PRINT TAB(7,22);"W"
PRINT TAB(11,22);"E"
PRINT TAB(19,22);"T"
PRINT TAB(23,22);"Y"
PRINT TAB(27,22);"U"
COLOUR 128:COLOUR 1
name$="A W S E D F T G Y H U J K : play notes"
IF note%>=0 name$="Note "+FNpianoLabel$(note%,pianoLastOctave%)+"   Pitch "+STR$(FNpianoPitchAt(note%,pianoLastOctave%))
IF pianoLastRest% name$="REST - one silent eighth-note slot"
IF pianoPlaying% name$="Playing "+STR$(pianoPlayIndex%)+"/"+STR$(pianoCount%)+"  "+STR$(pianoTempo%)+" BPM  P stops"
PRINT TAB(0,30);name$
PRINT TAB(0,31);"Score: pitch class; digit = octave.";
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
  VDU 5:MOVE x%-12,base%-30:PRINT "-";:VDU 4
  ENDPROC
ENDIF
step%=FNpianoStep(note%):y%=base%+step%*12
IF step%<2 LINE x%-24,base%,x%+24,base%
CIRCLE FILL x%,y%,12
LINE x%+12,y%,x%+12,y%+48
LINE x%+12,y%+48,x%+28,y%+36
LINE x%+28,y%+36,x%+24,y%+20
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
PROCpianoScoreNote(note%,pianoOctave%,608,658,TRUE)
ENDPROC

DEF FNpianoUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
