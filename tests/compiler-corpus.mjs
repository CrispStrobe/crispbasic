// Inputs for the independent C99-vs-BBCSDL differential gate. Expected bytes
// come from BBCSDL at test time; the compiler never consumes interpreter code.
export const compilerCorpus = [
    {
        name: 'scalar types and numeric print fields',
        source: `i%=42
x=1.25
s$="hello"
PRINT i%;x;s$
PRINT -12;0;123456789
PRINT STR$(i%)+":"+STR$(x)
END
`
    },
    {
        name: 'integer arithmetic and signed division',
        source: `a%=-17
b%=5
PRINT a% DIV b%;a% MOD b%;a% AND 255;a% OR 16;a% EOR 7
PRINT NOT 0;NOT -1;TRUE;FALSE
PRINT 7/2;2^3^2;INT(-1.2)
END
`
    },
    {
        name: 'FOR WHILE REPEAT and CASE',
        source: `total%=0
FOR i%=1 TO 5
  total%+=i%
NEXT i%
FOR j%=3 TO 1 STEP -1
  total%+=j%
NEXT
WHILE total%>18
  total%-=1
ENDWHILE
REPEAT
  total%+=1
UNTIL total%=20
CASE total% OF
WHEN 1,2: PRINT "bad"
WHEN 20
  PRINT "twenty"
OTHERWISE
  PRINT "bad-default"
ENDCASE
PRINT total%;i%;j%
END
`
    },
    {
        name: 'FOR post-test entry and evaluated bounds',
        source: `limit%=3
FOR i%=1 TO limit%
  limit%=0
  PRINT i%;
NEXT
PRINT
FOR i%=5 TO 1
  PRINT i%
NEXT
END
`
    },
    {
        name: 'nested block and inline conditionals',
        source: `FOR i%=0 TO 3
IF i%=1 THEN PRINT "one" ELSE PRINT STR$(i%)
IF i%<2 THEN
  IF i%=0 THEN
    PRINT "zero"
  ELSE
    PRINT "other"
  ENDIF
ELSE
  PRINT "large"
ENDIF
NEXT
END
`
    },
    {
        name: 'dynamic LOCAL and parameter restoration',
        source: `x%=91
a$="global"
PROCouter(7)
PRINT x%;a$
END
DEF PROCouter(x%)
LOCAL a$,z%
a$="outer"
PRINT x%;z%;a$
PROCinner
ENDPROC
DEF PROCinner
PRINT x%;a$
ENDPROC
`
    },
    {
        name: 'recursive functions and string returns',
        source: `PRINT FNfactorial(7)
PRINT FNdecorate("abc")
END
DEF FNfactorial(n%)
IF n%<=1 THEN =1
=n%*FNfactorial(n%-1)
DEF FNdecorate(s$)
LOCAL t$
t$="["+s$+"]"
=t$
`
    },
    {
        name: 'left to right effects and CASE evaluates once',
        source: `n%=0
PRINT FNnext+FNnext
CASE FNnext OF
WHEN 3: PRINT "three"
OTHERWISE: PRINT "wrong"
ENDCASE
PRINT n%
END
DEF FNnext
n%+=1
=n%
`
    },
    {
        name: 'multidimensional arrays and inclusive bounds',
        source: `DIM a%(2,3),b(1),s$(2)
FOR i%=0 TO 2
FOR j%=0 TO 3
  a%(i%,j%)=i%*10+j%
NEXT j%
s$(i%)=STR$(a%(i%,3))
NEXT i%
b(0)=1.5:b(1)=-0.25
PRINT s$(0)+","+s$(1)+","+s$(2)
PRINT b(0)+b(1);a%(2,3)
END
`
    },
    {
        name: 'string bytes slicing search and conversion',
        source: `s$="Grüße £éÿ"
PRINT LEFT$(s$,2);RIGHT$(s$,2);MID$(s$,3,3)
PRINT LEN(s$);ASC("A");INSTR("banana","na");INSTR("banana","na",4)
PRINT STRING$(3,"ab");CHR$(0);CHR$(255)
PRINT LEN(CHR$(0)+"x");VAL("12.5");STR$(12.5)
END
`
    },
    {
        name: 'mathematical functions',
        source: `PRINT ABS(-7);SGN(-2);SGN(0);SGN(3);SQR(81)
PRINT SIN(0);COS(0);TAN(0);ASN(0);ACS(1);ATN(0)
PRINT EXP(0);LN(1);LOG(100);RAD(180);DEG(PI)
END
`
    },
    {
        name: 'TIME assignment and centiseconds',
        source: `TIME=123
PRINT TIME>=123;TIME<200
TIME=0
PRINT TIME<100
END
`
    },
    {
        name: 'line INPUT and numeric INPUT',
        source: `INPUT "" name$
INPUT "" age%
PRINT name$+":"+STR$(age%)
END
`,
        input: 'Ada\n37\n'
    },
    {
        name: 'INPUT LINE preserves commas',
        source: `INPUT LINE "" s$
PRINT s$
END
`,
        input: 'one,two,three\n'
    },
    {name: 'numbered compact source', source: '10PRINT "compact"\n20a%=7\n30PRINT STR$(a%)\n40END\n'},
    {
        name: 'embedded NUL string comparison',
        source: `a$="a"+CHR$(0)+"b"
b$="a"+CHR$(0)+"c"
PRINT LEN(a$);a$=b$;a$<b$
PRINT MID$(a$,2,2)
END
`
    },
    {name: 'empty program', source: ''}
];
