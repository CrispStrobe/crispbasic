DIM A%(4)
A%()=5,3,9,1,7
FOR I%=1 TO 4
  FOR J%=0 TO 4-I%
    IF A%(J%)>A%(J%+1) THEN SWAP A%(J%),A%(J%+1)
  NEXT J%
NEXT I%
FOR K%=0 TO 4
  PRINT ;A%(K%)
NEXT K%
