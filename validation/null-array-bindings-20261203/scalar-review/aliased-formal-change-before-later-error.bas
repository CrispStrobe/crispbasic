DIM s{text$},p{text$}
s.text$="source":p.text$="formal"
ON ERROR PRINT p.text$;":";s.text$;":";ERR:END
PROCtake(s{},FNswap,1 DIV 0)
END
DEF FNswap
SWAP p{},s{}
=1
DEF PROCtake(p{},n,m)
ENDPROC
