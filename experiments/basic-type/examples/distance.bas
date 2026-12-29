PRINT "London to New York = ";FNarc(51.5074,-0.1278,40.7128,-74.006) " km"
END
DEF FNarc(latA,lonA,latB,lonB)
LOCAL h
h=SIN(RAD(latB-latA)/2)^2
h+=COSRAD(latA)*COSRAD(latB)*SIN(RAD(lonB-lonA)/2)^2
=2*6371*ASN(SQR(h))
