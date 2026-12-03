10 ON ERROR GOTO 40
20 DIM a$(-1)
30 END
40 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END
50 SWAP a$(),a$()
60 DIM a$(1):a$()="value":PRINT a$(0);":";a$(1)
70 END
