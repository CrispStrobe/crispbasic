REM Three linked rings on a 200 pixel canvas
w%=200:h%=200
VDU 23,22,w%;h%;8,16,16,128
PROCring(69,118,49,0,0,255)
PROCring(130,118,49,255,0,0)
PROCring(100,70,49,0,0,0)
END

DEF PROCring(a%,b%,size%,red%,green%,blue%)
LOCAL balance%,u%,v%
balance%=1-size%
v%=size%
PROCdot(a%,b%+size%,red%,green%,blue%)
PROCdot(a%,b%-size%,red%,green%,blue%)
PROCdot(a%+size%,b%,red%,green%,blue%)
PROCdot(a%-size%,b%,red%,green%,blue%)
WHILE u%<v%
  IF balance%>=0 THEN
    v%-=1
    balance%-=v%*2
  ENDIF
  u%+=1
  balance%+=u%*2+1
  PROCdot(a%+u%,b%+v%,red%,green%,blue%)
  PROCdot(a%-u%,b%+v%,red%,green%,blue%)
  PROCdot(a%+u%,b%-v%,red%,green%,blue%)
  PROCdot(a%-u%,b%-v%,red%,green%,blue%)
  PROCdot(a%+v%,b%+u%,red%,green%,blue%)
  PROCdot(a%-v%,b%+u%,red%,green%,blue%)
  PROCdot(a%+v%,b%-u%,red%,green%,blue%)
  PROCdot(a%-v%,b%-u%,red%,green%,blue%)
ENDWHILE
ENDPROC

DEF PROCdot(px%,py%,r%,g%,b%)
COLOUR 1,r%,g%,b%
GCOL 1
LINE px%*2,py%*2,px%*2,py%*2
ENDPROC
