// SPDX-License-Identifier: BSD-3-Clause
// Original fixed anchors, observed on pinned native BBCSDL before implementation.
// Numeric member names are addressable values; these fixtures do not use raw layout.
export const numericStructCases = [
    {
        "name": "numeric palette array is addressable and zero-initialized",
        "source": "DIM pal{0%(15)}\npal.0%(5)=17\nPRINT ;pal.0%(0);\":\";pal.0%(5);\":\";pal.0%(15)\n",
        "output": "0:17:0\r\n"
    },
    {
        "name": "digit-leading scalar and string member names retain literal spelling",
        "source": "DIM a{1abc%,0009$,12}\na.1abc%=7:a.0009$=\"s\":a.12=8\nPRINT ;a.1abc%;\":\";a.0009$;\":\";a.12\n",
        "output": "7:s:8\r\n"
    },
    {
        "name": "duplicate numeric member names retain first-member lookup",
        "source": "DIM a{0%,0%,last%}\na.0%=7:a.last%=9\nPRINT ;a.0%;\":\";a.last%\n",
        "output": "7:9\r\n"
    },
    {
        "name": "nested numeric members and numeric array members compose",
        "source": "DIM a{0{1%,2$(1)},3%(2)}\na.0.1%=7:a.0.2$(1)=\"s\":a.3%(2)=9\nPRINT ;a.0.1%;\":\";a.0.2$(1);\":\";a.3%(2)\n",
        "output": "7:s:9\r\n"
    },
    {
        "name": "structure arrays expose numeric scalar and string-array members",
        "source": "DIM a{(1) 0%,1$(1)}\na{(1)}.0%=7:a{(1)}.1$(0)=\"s\"\nPRINT ;a{(0)}.0%;\":\";a{(1)}.0%;\":\";a{(1)}.1$(0)\n",
        "output": "0:7:s\r\n"
    },
    {
        "name": "numeric structure copy preserves independent string values",
        "source": "DIM a{0%,1$},b{0%,1$}\na.0%=5:a.1$=\"v\":b{}=a{}:b.1$+=\"!\"\nPRINT ;a.0%;\":\";a.1$;\":\";b.0%;\":\";b.1$\n",
        "output": "5:v:5:v!\r\n"
    },
    {
        "name": "repeated numeric structure DIM retains scalar and string-array values",
        "source": "DIM a{0%,1$(1)}\na.0%=5:a.1$(1)=\"v\":DIM a{0%,1$(1)}\nPRINT ;a.0%;\":\";a.1$(1)\n",
        "output": "5:v\r\n"
    },
    {
        "name": "numeric prototype DIM zero-initializes and explicit copy transfers values",
        "source": "DIM p{0%,1$}\np.0%=5:p.1$=\"v\":DIM a{}=p{}\nPRINT ;a.0%;\":\";a.1$\na{}=p{}\nPRINT ;a.0%;\":\";a.1$\n",
        "output": "0:\r\n5:v\r\n"
    },
    {
        "name": "numeric structure reference parameters mutate caller values",
        "source": "DIM a{0%,1$}\na.0%=5:a.1$=\"v\":PROCchange(a{})\nPRINT ;a.0%;\":\";a.1$\nEND\nDEF PROCchange(p{})\np.0%+=2:p.1$+=\"!\"\nENDPROC\n",
        "output": "7:v!\r\n"
    },
    {
        "name": "numeric LOCAL structure bindings restore caller values",
        "source": "DIM a{0%,1$}\na.0%=5:a.1$=\"v\":PROCtest\nPRINT ;a.0%;\":\";a.1$\nEND\nDEF PROCtest\nLOCAL a{}\nDIM a{0%,1$}\nPRINT ;a.0%;\":\";a.1$\na.0%=9:a.1$=\"local\"\nENDPROC\n",
        "output": "0:\r\n5:v\r\n"
    },
    {
        "name": "leading zeros distinguish numeric member names",
        "source": "DIM a{0%,00%,01%,1%}\na.0%=1:a.00%=2:a.01%=3:a.1%=4\nPRINT ;a.0%;\":\";a.00%;\":\";a.01%;\":\";a.1%\n",
        "output": "1:2:3:4\r\n"
    },
    {
        "name": "exponent-looking member names are names and remain case-sensitive",
        "source": "DIM a{1E2,100,1e2}\na.1E2=1:a.100=2:a.1e2=3\nPRINT ;a.1E2;\":\";a.100;\":\";a.1e2\n",
        "output": "1:2:3\r\n"
    },
    {
        "name": "numeric members do not change decimal and exponent expressions",
        "source": "DIM a{0(1+2),1%(3)}\na.0(1)=.25:a.1%(2)=1E2\nPRINT ;a.0(1);\":\";a.1%(2);\":\";.5;\":\";0.25;\":\";1E2\n",
        "output": "0.25:100:0.5:0.25:100\r\n"
    },
    {
        "name": "numeric nested structure prototypes preserve member lookup",
        "source": "DIM p{0%,1$},a{0{}=p{}}\na.0.0%=7:a.0.1$=\"v\"\nPRINT ;a.0.0%;\":\";a.0.1$\n",
        "output": "7:v\r\n"
    },
    {
        "name": "numeric member-array negative bounds preserve Bad DIM and error line",
        "source": "ON ERROR PRINT ;ERR;\":\";ERL:END\nDIM a{0%(-1)}\nPRINT \"bad\"\n",
        "output": "10:2\r\n"
    },
    {
        "name": "numeric member-array invalid indices preserve Bad subscript and error line",
        "source": "DIM a{0%(1)}\nON ERROR PRINT ;ERR;\":\";ERL:END\nPRINT a.0%(2)\n",
        "output": "15:3\r\n"
    },
    {
        "name": "absent numeric members preserve No such variable and error line",
        "source": "DIM a{0%}\nON ERROR PRINT ;ERR;\":\";ERL:END\nPRINT a.1%\n",
        "output": "26:3\r\n"
    },
    {
        "name": "renamed numeric member layouts reject repeated DIM",
        "source": "DIM a{0%}\na.0%=7\nON ERROR PRINT ;ERR;\":\";ERL:END\nDIM a{1%}\nPRINT a.0%\n",
        "output": "10:4\r\n"
    },
    {
        "name": "paired continued DIM permits a new numeric field after the comma",
        "source": "DIM a{0%, \\\n\\ 1$(1)}\na.0%=7:a.1$(1)=\"v\"\nPRINT ;a.0%;\":\";a.1$(1)\n",
        "output": "7:v\r\n"
    },
    {
        "name": "DATA READ destinations include numeric member names",
        "source": "DIM a{0%,1$}\nREAD a.0%,a.1$\nPRINT ;a.0%;\":\";a.1$\nEND\nDATA 7,\"v\"\n",
        "output": "7:v\r\n"
    }
];

export const numericStructNativeCases = [
    {
        "name": "numeric members retain byte int32 int64 default float double and string suffixes",
        "source": "DIM a{0&,1%,2%%,3,4#,5$}\na.0&=257:a.1%=5:a.2%%=123:a.3=1.5:a.4#=2.5:a.5$=\"yes\"\nPRINT ;a.0&;\":\";a.1%;\":\";a.2%%;\":\";a.3;\":\";a.4#;\":\";a.5$\n",
        "output": "1:5:123:1.5:2.5:yes\r\n"
    }
];
