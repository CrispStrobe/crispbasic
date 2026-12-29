REM Factor a symmetric matrix into a lower triangle and its transpose
DIM sample(2,2)
sample() = 4,2,6, 2,10,9, 6,9,29
PROCfactor(sample())
PROCshow(sample())
END

DEF PROCfactor(input())
LOCAL r%,c%,p%,lower(),balance
DIM lower(DIM(input(),1),DIM(input(),2))
FOR c%=0 TO DIM(input(),2)
  FOR r%=c% TO DIM(input(),1)
    balance=input(r%,c%)
    FOR p%=0 TO c%-1
      balance-=lower(r%,p%)*lower(c%,p%)
    NEXT
    IF r%=c% THEN
      lower(r%,c%)=SQR(balance)
    ELSE
      lower(r%,c%)=balance/lower(c%,c%)
    ENDIF
  NEXT
NEXT
input()=lower()
ENDPROC

DEF PROCshow(grid())
LOCAL y%,x%
FOR y%=0 TO DIM(grid(),1)
  FOR x%=0 TO DIM(grid(),2)
    PRINT grid(y%,x%);
  NEXT
  PRINT
NEXT
ENDPROC
