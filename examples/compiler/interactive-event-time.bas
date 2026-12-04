n%=0
ON TIME n%+=1:RETURN
REPEAT UNTIL n%>=2
ON TIME OFF
PRINT ;n%;",";@msg%;",";@wparam%;",";@lparam%
END
