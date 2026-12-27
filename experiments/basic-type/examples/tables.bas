DIM city$(2), count%(2)
city$()="Oslo","Lima","Tokyo"
count%()=7,12,16
FOR i%=0 TO DIM(city$(),1)
  PRINT city$(i%);": ";count%(i%)
NEXT
PRINT "Total: ";SUM(count%())
