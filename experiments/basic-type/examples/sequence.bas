@%=5
DIM window%(2)
window%()=1,2,4
FOR term%=1 TO 10
  PRINT window%(0);
  PROCadvance(window%())
NEXT
PRINT
END

DEF PROCadvance(values%())
LOCAL index%,sum%
sum%=SUM(values%())
FOR index%=1 TO DIM(values%(),1)
  values%(index%-1)=values%(index%)
NEXT
values%(index%-1)=sum%
ENDPROC
