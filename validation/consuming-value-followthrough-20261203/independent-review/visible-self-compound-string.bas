10 ON ERROR PRINT ;ERR;":";REPORT$:END
20 s$="ab":s$+=s$:s$+=RIGHT$(s$)
30 PRINT s$;":";LEFT$(s$)
40 END
