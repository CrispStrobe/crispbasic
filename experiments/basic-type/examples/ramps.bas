REM Four bands, doubling the number of bars in each band
MODE 8
GCOL 1
FOR band%=1 TO 4
  count%=2^(band%+1)
  width%=1280/count%
  bottom%=256*(4-band%)
  FOR bar%=0 TO count%-1
    shade%=255*bar%/(count%-1)
    IF count%=8 OR count%=32 THEN shade%=255-shade%
    COLOUR 1,shade%,shade%,shade%
    RECTANGLE FILL width%*bar%,bottom%,width%,256
  NEXT
NEXT
