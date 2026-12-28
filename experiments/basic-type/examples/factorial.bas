PRINT ;FNproduct(10)
END
DEF FNproduct(N%)
IF N% <= 1 THEN = 1 ELSE = N% * FNproduct(N%-1)
