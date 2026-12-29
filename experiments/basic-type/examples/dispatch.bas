REM Choose the message style from the first character of each note
DIM job$(3,1)
job$()="Studio","!Check lights","Stage","?Sound ready","Lobby","Open doors","Booth","!Start recording"
FOR i%=0 TO 3
  PROCnotice(job$(i%,0),job$(i%,1))
NEXT
END

DEF PROCnotice(place$,note$)
CASE LEFT$(note$,1) OF
WHEN "!": PRINT place$;": ";MID$(note$,2);"!"
WHEN "?": PRINT place$;": ";MID$(note$,2);"?"
OTHERWISE PRINT place$;": ";note$
ENDCASE
ENDPROC
