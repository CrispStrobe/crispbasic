10 s$=STRING$(32,"x")
20 ON ERROR PRINT ;ERR;":";ERL;":";REPORT$;":";LEN(s$):END
30 n%=SQR(FNvalue$)
40 END
100 DEF FNvalue$
110 =s$
