DIM system(1,2)
system()=1,2,11, 2,3,18
PROCreduce(system())
FOR y%=0 TO 1
  FOR x%=0 TO 2
    PRINT system(y%,x%);
  NEXT
  PRINT
NEXT
END

DEF PROCreduce(a())
LOCAL col%,h%,w%,p%,x%,y%,scale
h%=DIM(a(),1)+1
w%=DIM(a(),2)+1
FOR y%=0 TO h%-1
  IF col%>=w% EXIT FOR
  p%=y%
  WHILE a(p%,col%)=0
    p%+=1
    IF p%=h% THEN
      p%=y%
      col%+=1
      IF col%=w% EXIT FOR
    ENDIF
  ENDWHILE
  FOR x%=0 TO w%-1
    SWAP a(p%,x%),a(y%,x%)
  NEXT
  scale=a(y%,col%)
  IF scale<>0 THEN FOR x%=0 TO w%-1 : a(y%,x%)/=scale : NEXT
  FOR p%=0 TO h%-1
    IF p%<>y% THEN
      scale=a(p%,col%)
      FOR x%=0 TO w%-1
        a(p%,x%)-=a(y%,x%)*scale
      NEXT
    ENDIF
  NEXT
  col%+=1
NEXT
ENDPROC
