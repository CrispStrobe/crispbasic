DIM lamps%(12)
FOR i%=2 TO 12 STEP 2
  lamps%(i%)=NOT lamps%(i%)
NEXT
FOR i%=3 TO 12 STEP 3
  lamps%(i%)=NOT lamps%(i%)
NEXT
FOR i%=1 TO 12
  IF lamps%(i%) PRINT "Lamp ";i%
NEXT
