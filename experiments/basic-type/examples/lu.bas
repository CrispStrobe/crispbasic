REM Factor a two-by-two matrix with a row swap when needed
a=2:b=3
c=4:d=8
p=1:q=0
IF c>a THEN
  SWAP a,c
  SWAP b,d
  SWAP p,q
ENDIF
m=c/a
z=d-m*b
@%=&102050A
PRINT "Lower"
PRINT STR$(1) ", " STR$(0)
PRINT STR$(m) ", " STR$(1)
PRINT
PRINT "Upper"
PRINT STR$(a) ", " STR$(b)
PRINT STR$(0) ", " STR$(z)
PRINT
PRINT "Permutation"
PRINT STR$(p) ", " STR$(q)
PRINT STR$(q) ", " STR$(p)
PRINT
