PRINT ;FNscore("ABCB")
END

DEF FNscore(text$)
LOCAL i%,rank%,last%,sum%,cost%()
DIM cost%(3)
cost%()=0,3,7,12
FOR i%=1 TO LEN(text$)
  rank%=INSTR("ABC",MID$(text$,i%,1))
  IF rank%>=last% sum%+=cost%(rank%) ELSE sum%-=cost%(rank%)
  last%=rank%
NEXT
=sum%
