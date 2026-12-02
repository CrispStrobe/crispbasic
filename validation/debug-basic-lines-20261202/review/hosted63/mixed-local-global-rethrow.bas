s$="global"
ON ERROR PRINT "outer:";ERR;":";s$:END
PROCp
PRINT "after:";s$
END
DEF PROCp
LOCAL s$:s$="local"
ON ERROR LOCAL PRINT "local:";ERR;":";s$:ENDPROC
ON ERROR RESTORE ERROR:ERROR 77,"rethrow"
ERROR 99,"first"
ENDPROC
