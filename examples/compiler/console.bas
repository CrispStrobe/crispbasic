REM Exercise real MCU UART, binary64 formatting, maths and strings.
PRINT "board console"
DIM values(2),words$(1)
values()=0
values()=12345,1.25,SQR(81)+ABS(-2.5)
words$()="string","check"
PRINT values(0)
PRINT values(1)
PRINT values(2)
PRINT LEFT$(words$(0),3)+RIGHT$(words$(1),2)
PRINT "done"
END
