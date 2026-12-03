FOR i%=1 TO @COUNT@
PROCattempt
NEXT
PRINT "done"
END
DEF PROCattempt
ON ERROR LOCAL ENDPROC
LOCAL s$,r$
s$="ab":s$+=s$:s$+=RIGHT$(s$)
r$=LEFT$(s$)
IF s$<>"ababb" OR r$<>"abab" THEN ERROR 99,"wrong"
ENDPROC
