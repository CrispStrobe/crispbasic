DIM s{text$},t{text$},p{text$}
s.text$="first":t.text$="second":p.text$="caller"
ON ERROR PRINT REPORT$:END
PROCtake(s{},t{},0)
PRINT s.text$;":";t.text$;":";p.text$
END
DEF PROCtake(p{},p{},n%)
p.text$+="!":PRINT p.text$
ENDPROC
