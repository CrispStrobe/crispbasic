s$="live":side%=0
ON ERROR PRINT ;ERR;":";REPORT$;":";s$;":";side%:END
s$+=FNnum(s$)
END
DEF FNnum(RETURN a$)
a$="updated":side%+=1
=7
