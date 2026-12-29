REM Transform a pair of hex words using eight rows of colour indices
DIM shades&(7,15),pair%(1)
shades&()=0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15, \
\ 15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0, \
\ 1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0, \
\ 2,3,4,5,6,7,8,9,10,11,12,13,14,15,0,1, \
\ 0,2,4,6,8,10,12,14,1,3,5,7,9,11,13,15, \
\ 1,3,5,7,9,11,13,15,0,2,4,6,8,10,12,14, \
\ 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15, \
\ 15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0
pair%()=&1234FFFF,&00FF00FF
offset%=&00000001
PROCmix(pair%(),offset%,shades&())
PRINT ~pair%(0) pair%(1)
END

DEF PROCmix(data%(),bump%,map&())
LOCAL pos%,word%,part&,packed%
word%=FNwrap(data%(0)+bump%)
FOR pos%=0 TO 3
  part&=(word% >>> (pos%*8)) AND 255
  packed%+=(map&(pos%*2,part& MOD 16)+16*map&(pos%*2+1,part& DIV 16)) << (pos%*8)
NEXT
word%=((packed% << 5) OR (packed% >>> 27)) EOR data%(1)
data%(1)=data%(0)
data%(0)=word%
ENDPROC

DEF FNwrap(number)
WHILE number>&7FFFFFFF
  number-=2^32
ENDWHILE
WHILE number<&80000000
  number+=2^32
ENDWHILE
=number
