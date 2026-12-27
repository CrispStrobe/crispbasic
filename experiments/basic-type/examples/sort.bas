DIM level%(5)
level%()=28,-7,105,4,0,-7
FOR i%=0 TO 4
  FOR j%=i%+1 TO 5
    IF level%(i%)>level%(j%) THEN SWAP level%(i%),level%(j%)
  NEXT
NEXT
FOR k%=0 TO 5
  PRINT level%(k%);
NEXT
PRINT
END
