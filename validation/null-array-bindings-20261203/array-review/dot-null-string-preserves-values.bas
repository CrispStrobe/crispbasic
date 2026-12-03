10 ON ERROR GOTO 40
20 DIM a$(-1)
30 END
40 DIM b$(1,1),c$(1):c$()="kept"
50 ON ERROR PRINT ;ERR;":";ERL;":";c$(0);":";c$(1):END
60 c$()=a$().b$()
70 END
