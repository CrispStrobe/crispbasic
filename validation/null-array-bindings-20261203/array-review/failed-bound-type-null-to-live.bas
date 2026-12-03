10 ON ERROR GOTO 40
20 DIM a$("invalid")
30 END
40 DIM b$(0):b$(0)="live"
50 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$:END
60 SWAP a$(),b$()
70 PRINT a$(0)
80 END
