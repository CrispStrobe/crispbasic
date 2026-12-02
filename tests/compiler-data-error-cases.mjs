// SPDX-License-Identifier: BSD-3-Clause
// Independent fixed bytes observed on both pinned interpreter profiles.
// The first source preserves the complete original #65 review counterexample.
// DATA names remain un-tokenized; uppercase SQR is an array name here.
export const dataErrorCases = [
    {
        "name": "array READ identity: original",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 dummy%=1+\\\n30 \\1\n70 READ n%\n100 END\n200 DATA SQR(-1)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: ordinary-missing",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 n%=missing%(1/0)\n100 END\n",
        "output": "26:70:No such variable\r\n"
    },
    {
        "name": "array READ identity: missing-array",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA missing%(1/0)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: builtin-array-before-index",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA SQR(1/0)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: lowercase-undefined",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA sqr(1/0)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: lowercase-defined",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 DIM sqr(2):sqr(1)=42\n70 READ n%:PRINT ;n%\n100 END\n200 DATA sqr(1)\n",
        "output": "42\r\n"
    },
    {
        "name": "array READ identity: missing-text-index",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA SQR(\"x\")\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: present-array-zero-divisor",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 DIM sqr(2)\n70 READ n%\n100 END\n200 DATA sqr(1/0)\n",
        "output": "18:200:Division by zero\r\n"
    },
    {
        "name": "array READ identity: present-array-bad-index",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 DIM sqr(2)\n70 READ n%\n100 END\n200 DATA sqr(3)\n",
        "output": "15:200:Bad subscript\r\n"
    },
    {
        "name": "array READ identity: present-array-case",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 DIM sqr(2)\n70 READ n%\n100 END\n200 DATA SQR(1)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: scalar-same-name",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 sqr=42\n70 READ n%\n100 END\n200 DATA sqr(1)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: null-local",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 PROCtest\n100 END\n150 DEF PROCtest\n160 LOCAL sqr()\n170 READ n%\n180 ENDPROC\n200 DATA sqr(1/0)\n",
        "output": "14:200:Bad use of array\r\n"
    },
    {
        "name": "array READ identity: unused-function",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA FNbad(1/0)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: undefined-left",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA missing+SQR(1/0)\n",
        "output": "26:200:No such variable\r\n"
    },
    {
        "name": "array READ identity: index-before-later-expression",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 DIM a(1,1)\n70 READ n%\n100 END\n200 DATA a(2,1/0)\n",
        "output": "15:200:Bad subscript\r\n"
    },
    {
        "name": "array READ identity: null-parameter",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n20 PROCtest(sqr())\n100 END\n150 DEF PROCtest(sqr())\n170 READ n%\n180 ENDPROC\n200 DATA sqr(1/0)\n",
        "output": "14:200:Bad use of array\r\n"
    },
    {
        "name": "array READ identity: missing-single-scalar",
        "source": "10 ON ERROR PRINT ;ERR;\":\";ERL;\":\";REPORT$:END\n70 READ n%\n100 END\n200 DATA SQR\n",
        "output": "26:200:No such variable\r\n"
    }
];
