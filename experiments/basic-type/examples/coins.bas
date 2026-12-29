REM Count combinations in any order
amount%=100
DIM coin%(3),ways(amount%)
coin%()=1,5,10,25
ways(0)=1
FOR i%=0 TO DIM(coin%(),1)
  FOR v%=coin%(i%) TO amount%
    ways(v%)+=ways(v%-coin%(i%))
  NEXT
NEXT
PRINT ways(amount%) " combinations"
