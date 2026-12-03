10 s$=STRING$(128,"x"):DIM a$(0):a$(0)="array":DIM s{text$}:s.text$="kept"
20 FOR i%=1 TO 25:PROCattempt:NEXT
30 PRINT "done"
40 END
100 DEF PROCattempt
110 ON ERROR LOCAL ENDPROC
120 PROCtake(s{},FNread)
130 ENDPROC
200 DEF FNread
210 RESTORE 400:READ n%
220 =n%
300 DEF PROCtake(t{},n%)
310 ENDPROC
400 DATA s$+(a$(0)+(missing+))
