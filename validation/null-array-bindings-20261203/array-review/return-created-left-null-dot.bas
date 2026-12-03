PROCtest(a())
DIM b(0),c(0)
ON ERROR PRINT ;ERR;":";REPORT$:END
c()=a().b()
END
DEF PROCtest(RETURN x())
ENDPROC
