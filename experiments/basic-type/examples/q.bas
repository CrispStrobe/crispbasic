PRINT "Q from 25 to 36: ";
FOR j%=25 TO 36
  PRINT ;FNterm(j%,falls%) " ";
NEXT
PRINT
PRINT "Middle sample: ";FNterm(512,falls%)
PRINT "Last sample: ";FNterm(12345,falls%)
PRINT "Downward steps: ";falls%" so far"
END

DEF FNterm(limit%,RETURN total%)
LOCAL k%,memo%()
IF limit%<3 THEN =1 ELSE IF limit%=3 THEN =2
DIM memo%(limit%)
memo%(1)=1
memo%(2)=1
memo%(3)=2
total%=0
FOR k%=3 TO limit%
  memo%(k%)=memo%(k%-memo%(k%-1))+memo%(k%-memo%(k%-2))
  IF memo%(k%)<memo%(k%-1) THEN total%+=1
NEXT
=memo%(limit%)
