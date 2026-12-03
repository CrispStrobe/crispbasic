FOR i%=1 TO 25
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
LOCAL s$,r$,n%
ON ERROR LOCAL PROCrecord:ENDPROC
s$="abcabc"
n%=INSTR(s$,FNreplace$,FNsafe)
IF i%=1 THEN PRINT ;n%;":";s$
ENDPROC
DEF PROCrecord
IF i%=1 THEN PRINT ;ERR;":";REPORT$
ENDPROC
DEF FNreplace$
s$="new"
="bc"
DEF FNsafe
ON ERROR LOCAL =3
ERROR 98,"local"
=0
