// SPDX-License-Identifier: BSD-3-Clause
// Independent numbered/unnumbered probes of continuation lookahead, error
// order and DATA cursor movement. Fixed bytes are checked against both pinned
// interpreter profiles by the existing ON ERROR parity suites.
// The four "cursor only" probes isolate source location. The preserved full
// probes separately record existing SQR and DIM error-code/message mismatches;
// they do not establish parity for those error identities.
export const errorLineCases = [
    {
        "name": "source cursor: div-rhs-record",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1 DIV\\\n70 \\0\n100 END\n",
        "output": "18:70:Division by zero\r\n"
    },
    {
        "name": "source cursor: div-lookahead-record",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1 DIV 0\\\n70 \\+1\n100 END\n",
        "output": "18:70:Division by zero\r\n"
    },
    {
        "name": "source cursor: exponent-before-lookahead",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x=0^-1\\\n70 \\+1\n100 END\n",
        "output": "18:20:Division by zero\r\n"
    },
    {
        "name": "source cursor: parenthesis-before-lookahead",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=(1 DIV 0)\\\n70 \\+1\n100 END\n",
        "output": "18:20:Division by zero\r\n"
    },
    {
        "name": "source cursor: undefined-before-lookahead",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=missing%\\\n70 \\+1\n100 END\n",
        "output": "26:20:No such variable\r\n"
    },
    {
        "name": "source cursor: undefined-after-lookahead",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1+\\\n70 \\missing%\n100 END\n",
        "output": "26:70:No such variable\r\n"
    },
    {
        "name": "source cursor only: sqrt-argument-continuation",
        "source": "10 ON ERROR PRINT ;ERL:END\n20 x=SQR(\\\n70 \\-1)\n100 END\n",
        "output": "70\r\n"
    },
    {
        "name": "source cursor only: sqrt-closing-continuation",
        "source": "10 ON ERROR PRINT ;ERL:END\n20 x=SQR(-1\\\n70 \\)\n100 END\n",
        "output": "70\r\n"
    },
    {
        "name": "source cursor only: sqrt-complete-before-continuation",
        "source": "10 ON ERROR PRINT ;ERL:END\n20 x=SQR(-1)\\\n70 \\+1\n100 END\n",
        "output": "20\r\n"
    },
    {
        "name": "source cursor: three-record-div-lookahead",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1 DIV\\\n40 \\0\\\n70 \\+1\n100 END\n",
        "output": "18:70:Division by zero\r\n"
    },
    {
        "name": "source cursor: after-return-caller-record",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=FNvalue(\\\n70 \\2) DIV 0\n100 END\n200 DEF FNvalue(n%)=n%\n",
        "output": "18:70:Division by zero\r\n"
    },
    {
        "name": "source cursor: callee-error-record",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=FNvalue(\\\n70 \\2)\n100 END\n200 DEF FNvalue(n%)=1 DIV 0\n",
        "output": "18:200:Division by zero\r\n"
    },
    {
        "name": "source cursor: first-argument-before-next",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x=FNvalue(missing%,\\\n70 \\2)\n100 END\n200 DEF FNvalue(a,b)=a+b\n",
        "output": "26:20:No such variable\r\n"
    },
    {
        "name": "source cursor: later-argument-record",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x=FNvalue(1,\\\n70 \\missing%)\n100 END\n200 DEF FNvalue(a,b)=a+b\n",
        "output": "26:70:No such variable\r\n"
    },
    {
        "name": "source cursor: mid-type-before-later-side-effect",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x$=MID$(42,\\\n70 \\FNside)\n100 END\n200 DEF FNside\n210 PRINT \"unexpected\"\n220 =1\n",
        "output": "6:20:Type mismatch\r\n"
    },
    {
        "name": "source cursor: array-bound-before-later-side-effect",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n15 DIM a%(1,1)\n20 x=a%(2,\\\n70 \\FNside)\n100 END\n200 DEF FNside\n210 PRINT \"unexpected\"\n220 =1\n",
        "output": "15:20:Bad subscript\r\n"
    },
    {
        "name": "source cursor: assignment-overflow-after-continuation",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1E100\\\n70 \\+0\n100 END\n",
        "output": "20:70:Number too big\r\n"
    },
    {
        "name": "source cursor only: continued-dim-negative-bound",
        "source": "10 ON ERROR PRINT ;ERL:END\n20 DIM a%(\\\n70 \\-1)\n100 END\n",
        "output": "70\r\n"
    },
    {
        "name": "source cursor: colon-after-continuation",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 x%=1+\\\n70 \\2:y%=1 DIV 0\n100 END\n",
        "output": "18:70:Division by zero\r\n"
    },
    {
        "name": "source cursor: read-numeric-data-type",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 dummy%=1+\\\n30 \\1\n70 READ n%\n100 END\n200 DATA \"x\"\n",
        "output": "6:200:Type mismatch\r\n"
    },
    {
        "name": "source cursor: read-data-undefined",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 dummy%=1+\\\n30 \\1\n70 READ n%\n100 END\n200 DATA missing%\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "source cursor: read-data-overflow",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 dummy%=1+\\\n30 \\1\n70 READ n%\n100 END\n200 DATA 1E100\n",
        "output": "20:200:Number too big\r\n"
    },
    {
        "name": "source cursor: unnumbered-after-rhs",
        "source": "ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\nx%=1 DIV\\\n\\0\nEND\n",
        "output": "18:3:Division by zero\r\n"
    },
    {
        "name": "source cursor: unnumbered-earlier-power",
        "source": "ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\nx=0^-1\\\n\\+1\nEND\n",
        "output": "18:2:Division by zero\r\n"
    }
];
