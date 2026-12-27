PRINT FNlabel("London:UK")
PRINT FNlabel("Tokyo:Japan")
END

DEF FNlabel(s$)
LOCAL split%,city$,country$
split%=INSTR(s$,":")
city$=LEFT$(s$,split%-1)
country$=MID$(s$,split%+1)
=country$+" / "+city$
