REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: a playable keyboard and a retained musical sketchbook.
PROCmain
END

DEF PROCmain
LOCAL key$,playTick%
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
playTick%=TIME
REPEAT
  key$=INKEY$(1)
  PROCpianoAction(key$)
  IF FNpianoUpper$(key$)="P" playTick%=TIME-20:SOUND OFF
  IF FNpianoUpper$(key$)="C" OR pianoQuit% SOUND OFF
  IF pianoSoundPitch%>=0 SOUND 17,-12,pianoSoundPitch%,4
  IF pianoPlaying% AND FNpianoElapsed(TIME,playTick%)>=20 THEN
    playTick%=TIME
    PROCpianoPlayStep
    IF pianoSoundPitch%>=0 SOUND 17,-12,pianoSoundPitch%,4
  ENDIF
  IF pianoChanged% PROCpianoDraw(pianoLast%)
UNTIL pianoQuit%
SOUND OFF
ON
ENDPROC

DEF PROCpianoInit
DIM pianoNotes%(23),pianoOctaves%(23)
pianoOctave%=4:pianoPrint%=TRUE
pianoQuit%=FALSE:pianoChanged%=TRUE
PROCpianoClear
ENDPROC

DEF PROCpianoClear
pianoCount%=0:pianoDropped%=0
pianoLast%=-1:pianoLastOctave%=pianoOctave%
pianoPlaying%=FALSE:pianoPlayIndex%=0:pianoActive%=-1
pianoSoundPitch%=-1:pianoChanged%=TRUE
ENDPROC

DEF PROCpianoAction(key$)
LOCAL note%,code%
pianoChanged%=FALSE:pianoSoundPitch%=-1
IF LEN(key$)<>1 ENDPROC
key$=FNpianoUpper$(key$):code%=ASC(key$)
IF key$="Q" pianoQuit%=TRUE:pianoPlaying%=FALSE
IF key$="[" OR code%=136 PROCpianoOctave(-1)
IF key$="]" OR code%=137 PROCpianoOctave(1)
IF key$="N" pianoPrint%=NOT pianoPrint%:pianoChanged%=TRUE
IF key$="C" PROCpianoClear
IF key$="P" THEN
  IF pianoPlaying% THEN
    pianoPlaying%=FALSE:pianoActive%=-1
  ELSE
    PROCpianoPlayStart
  ENDIF
  pianoChanged%=TRUE
ENDIF
note%=FNpianoIndex(key$)
IF note%>=0 THEN
  pianoPlaying%=FALSE:pianoActive%=-1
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

DEF PROCpianoRecord(note%)
LOCAL i%
IF NOT pianoPrint% OR note%<0 OR note%>12 ENDPROC
REM Keep the latest 24 notes. Octaves travel with notes during a scroll.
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
ENDPROC

DEF PROCpianoPlayStep
pianoSoundPitch%=-1
IF NOT pianoPlaying% ENDPROC
IF pianoPlayIndex%>=pianoCount% pianoPlaying%=FALSE:ENDPROC
pianoActive%=pianoPlayIndex%
pianoLast%=pianoNotes%(pianoPlayIndex%)
pianoLastOctave%=pianoOctaves%(pianoPlayIndex%)
pianoSoundPitch%=FNpianoPitchAt(pianoLast%,pianoLastOctave%)
pianoPlayIndex%+=1:pianoChanged%=TRUE
IF pianoPlayIndex%=pianoCount% pianoPlaying%=FALSE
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
PRINT TAB(0,2);"[ ] / arrows: octave   N: print on/off"
PRINT TAB(0,3);"P: play/stop   C: clear   Q: quit"
PRINT TAB(0,4);"Score: pitch class; digit = octave."
state$="OFF"
IF pianoPrint% state$="ON"
PRINT TAB(0,6);"Octave ";pianoOctave%;"   Print ";state$;"   Notes ";pianoCount%;"/24"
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
  PRINT TAB(3,10);"Play some notes. Your score stays."
  PRINT TAB(3,17);"P plays it back; a key takes over."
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
IF pianoPlaying% name$="Playing "+STR$(pianoPlayIndex%)+"/"+STR$(pianoCount%)+"   P stops; Q exits"
PRINT TAB(0,30);name$
ENDPROC

DEF PROCpianoScoreNote(note%,octave%,x%,base%,active%)
LOCAL y%,step%,colour%
IF note%<0 OR note%>12 ENDPROC
step%=FNpianoStep(note%):y%=base%+step%*12
colour%=1
IF active% colour%=3
GCOL 0,colour%
IF step%<2 LINE x%-24,base%,x%+24,base%
CIRCLE FILL x%,y%,12
LINE x%+12,y%,x%+12,y%+48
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
