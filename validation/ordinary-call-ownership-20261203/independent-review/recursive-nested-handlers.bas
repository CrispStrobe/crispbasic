t$="caller"
PRINT ;FNwalk("live",3);":";t$
END
DEF FNwalk(t$,n%)
ON ERROR LOCAL =LEN(t$)
IF n%=0 THEN ERROR 99,"leaf"
=FNwalk(t$,n%-1)+1
