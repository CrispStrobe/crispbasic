REM SPDX-License-Identifier: BSD-3-Clause
REM Original new work: elapsed-time clock activity.
PROCmain
END

DEF PROCmain
LOCAL h%,m%,s%,shown%,key$
MODE 1
COLOUR 0,9,18,30
COLOUR 1,233,239,246
COLOUR 2,98,226,190
COLOUR 3,252,95,95
COLOUR 1
OFF
clockView%=3
PROCclockRestore(TIME)
REPEAT
IF NOT clockShared% THEN
CLS
PRINT "CLOCK - set a time"
PRINT "Hours, minutes, seconds then Return."
PRINT "Return now for 12:00:00. Q to finish."
PRINT
h%=FNclockRead("Hours (0-23): ",23)
IF h%=-1 ON:ENDPROC
IF h%=-2 THEN
h%=12:m%=0:s%=0
ELSE
m%=FNclockRead("Minutes (0-59): ",59)
IF m%<0 ON:ENDPROC
s%=FNclockRead("Seconds (0-59): ",59)
IF s%<0 ON:ENDPROC
ENDIF
PROCclockSet(h%,m%,s%,TIME)
ENDIF
shown%=-1
REPEAT
PROCclockAdvance(TIME)
IF clockSeconds%<>shown% PROCclockDraw:shown%=clockSeconds%
key$=FNclockUpper$(INKEY$(5))
IF key$>="1" AND key$<="3" clockView%=VAL(key$):shown%=-1
IF key$="4" key$="R"
IF key$=" " clockView%=clockView% MOD 3+1:shown%=-1
UNTIL key$="Q" OR key$="R"
PROCclockStore(TIME)
clockShared%=FALSE
UNTIL key$="Q"
ON
ENDPROC

DEF PROCclockRestore(tick%)
clockShared%=(Z%=&454C53 AND V%=&434C4B AND X%>=0 AND X%<86400)
IF NOT clockShared% ENDPROC
PROCclockSet(X% DIV 3600,(X% DIV 60) MOD 60,X% MOD 60,W%)
PROCclockAdvance(tick%)
ENDPROC

DEF PROCclockStore(tick%)
IF Z%<>&454C53 ENDPROC
PROCclockAdvance(tick%)
X%=clockSeconds%:V%=&434C4B
REM Retain the fraction by storing the tick at the last whole second.
W%=clockLastTick%-clockRemainder%
ENDPROC

DEF FNclockValid(h%,m%,s%)
=(h%>=0 AND h%<24 AND m%>=0 AND m%<60 AND s%>=0 AND s%<60)

DEF FNclockDigits(value$,maximum%)
LOCAL i%,valid%,code%
valid%=(LEN(value$)>0 AND LEN(value$)<=2)
FOR i%=1 TO LEN(value$)
code%=ASC(MID$(value$,i%,1))
IF code%<48 OR code%>57 valid%=FALSE
NEXT
IF valid% IF VAL(value$)>maximum% valid%=FALSE
=valid%

DEF FNclockRead(prompt$,maximum%)
LOCAL value$,valid%
REPEAT
PRINT prompt$;
INPUT LINE value$
IF FNclockUpper$(value$)="Q" =-1
IF value$="" AND maximum%=23 =-2
valid%=FNclockDigits(value$,maximum%)
IF NOT valid% PRINT "Use a whole number in the range."
UNTIL valid%
=VAL(value$)

DEF PROCclockSet(h%,m%,s%,tick%)
clockView%=3
clockSeconds%=h%*3600+m%*60+s%
clockLastTick%=tick%
clockRemainder%=0
ENDPROC

DEF PROCclockAdvance(tick%)
LOCAL elapsed,total,whole%
elapsed=1.0*tick%-clockLastTick%
IF elapsed<0 elapsed=elapsed+4294967296
total=clockRemainder%+elapsed
whole%=INT(total/100)
clockRemainder%=total-whole%*100.0
clockSeconds%=(clockSeconds%+whole%) MOD 86400
clockLastTick%=tick%
ENDPROC

DEF FNclockTwo$(number%)
=RIGHT$("0"+STR$(number%),2)

DEF FNclockText$
=FNclockTwo$(clockSeconds% DIV 3600)+":"+FNclockTwo$((clockSeconds% DIV 60) MOD 60)+":"+FNclockTwo$(clockSeconds% MOD 60)

DEF PROCclockDraw
LOCAL i%,r%,angle,hours,minutes,seconds,x%,y%,label$
CLS
COLOUR 2
PRINT TAB(1,0);"CLOCK - follow the hands"
COLOUR 1
PRINT TAB(1,2);"1 hands   2 digits   3 both   4 set"
IF clockView%=2 THEN
  PROCclockDigital
ELSE
  IF clockView%<>1 COLOUR 2:PRINT TAB(16,4);FNclockText$
  GCOL 0,2
  CIRCLE 640,480,332
  FOR i%=0 TO 59
    r%=308
    IF i% MOD 5=0 r%=292
    angle=2*PI*i%/60
    MOVE 640+r%*SIN(angle),480+r%*COS(angle)
    DRAW 640+318*SIN(angle),480+318*COS(angle)
  NEXT
  GCOL 0,1
  VDU 5
  FOR i%=1 TO 12
    angle=PI*i%/6:label$=STR$(i%)
    x%=640+258*SIN(angle)-16*LEN(label$)
    y%=496+258*COS(angle)
    MOVE x%,y%:PRINT label$;
  NEXT
  VDU 4
  seconds=clockSeconds% MOD 60
  minutes=(clockSeconds% DIV 60) MOD 60+seconds/60
  hours=(clockSeconds% DIV 3600) MOD 12+minutes/60
  PROCclockHand(hours*PI/6,152,1)
  PROCclockHand(minutes*PI/30,224,2)
  PROCclockHand(seconds*PI/30,284,3)
  GCOL 0,1:CIRCLE FILL 640,480,11
  COLOUR 1:PRINT TAB(2,28);"Hour"
  COLOUR 2:PRINT TAB(12,28);"Minute"
  COLOUR 3:PRINT TAB(25,28);"Second"
ENDIF
COLOUR 1:PRINT TAB(2,30);"Space cycle   R reset   Q finish"
ENDPROC

DEF PROCclockDigital
LOCAL i%,x%,text$,digit$
text$=FNclockText$:x%=96
GCOL 0,2
RECTANGLE 44,316,1192,392
FOR i%=1 TO 8
  digit$=MID$(text$,i%,1)
  IF digit$=":" THEN
    GCOL 0,1
    CIRCLE FILL x%+32,558,14
    CIRCLE FILL x%+32,456,14
    x%+=80
  ELSE
    PROCclockDigit(x%,VAL(digit$)):x%+=156
  ENDIF
NEXT
COLOUR 2
PRINT TAB(6,24);"HOURS"
PRINT TAB(16,24);"MINUTES"
PRINT TAB(28,24);"SECONDS"
ENDPROC

DEF PROCclockDigit(x%,digit%)
LOCAL mask%
REM Seven segment bits run clockwise from the top, then across the middle.
mask%=VAL(MID$("063006091079102109125007127111",digit%*3+1,3))
GCOL 0,2
IF mask% AND 1 RECTANGLE FILL x%+16,624,94,16
IF mask% AND 2 RECTANGLE FILL x%+110,520,16,104
IF mask% AND 4 RECTANGLE FILL x%+110,400,16,104
IF mask% AND 8 RECTANGLE FILL x%+16,384,94,16
IF mask% AND 16 RECTANGLE FILL x%,400,16,104
IF mask% AND 32 RECTANGLE FILL x%,520,16,104
IF mask% AND 64 RECTANGLE FILL x%+16,504,94,16
ENDPROC

DEF PROCclockHand(angle,length%,colour%)
GCOL 0,colour%
MOVE 640,480
DRAW 640+length%*SIN(angle),480+length%*COS(angle)
ENDPROC

DEF FNclockUpper$(key$)
IF LEN(key$)<>1 =key$
IF ASC(key$)>=97 AND ASC(key$)<=122 =CHR$(ASC(key$)-32)
=key$
