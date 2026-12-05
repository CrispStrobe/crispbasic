// SPDX-License-Identifier: BSD-3-Clause
export const uiInput = `CASE probeStage% OF
WHEN 0:
IF a%(0)=0 THEN PROCprobeEvent(&401,193,9,""):probeStage%=1
WHEN 1:
IF a%(0)=4 THEN PROCprobeEvent(&303,0,0,"d"):probeStage%=2
WHEN 2:
IF a%(0)=0 THEN OSCLI "SCREENSAVE dark-mode.bmp":probeStage%=3
WHEN 3:
IF a%(0)=1 THEN
OSCLI "SCREENSAVE keyword-tooltip.bmp"
PROCprobeEvent(&300,&4000004F,0,"")
probeStage%=4
ENDIF
WHEN 4:
IF a%(0)=0 THEN PROCprobeEvent(&100,0,0,""):probeStage%=5
ENDCASE`;

// SDL's dummy driver has no hardware pointer. Keep it over PRINT on the
// second line of the standard fixture using SDLIDE's graphics coordinates.
export const tooltipMouse = `WHEN 5:
IF probeStage%=3 THEN
r%(0)=170:r%(1)=1012:r%(2)=0
ELSE
MOUSE r%(0),r%(1),r%(2)
ENDIF
rc%=3`;

// The first Run goes through SDLIDE's usual asynchronous child command.
// Keep its private interpreter non-executable until just before the retry.
export const recoverySetup = 'probeStage%=50:recoveryDue%=0';
export const recoveryInput = `CASE probeStage% OF
WHEN 50:
IF a%(0)=0 THEN
SYS "chmod", @lib$+"../bbcsdl", &180 TO recoveryResult%
IF recoveryResult% THEN ERROR 254,"Cannot disable the preview child interpreter"
PROCprobeEvent(&401,251,9,""):probeStage%=51
ENDIF
ENDPROC
WHEN 51:
IF a%(0)=4 THEN PROCprobeEvent(&303,0,0,"r"):probeStage%=52:recoveryDue%=TIME+25
ENDPROC
WHEN 52:
IF TIME>=recoveryDue% THEN
OSCLI "SCREENSAVE first-run-alert.bmp"
PROCprobeEvent(&300,13,0,""):probeStage%=53:recoveryDue%=TIME+20
ENDIF
ENDPROC
WHEN 53:
IF a%(0)=0 AND TIME>=recoveryDue% THEN probeStage%=0
ENDPROC
ENDCASE`;
export const recoveryRetry = `probeFile%=OPENIN("chained.bmp")
IF probeFile% CLOSE#probeFile%:ERROR 254,"First Run unexpectedly reached the child program"
SYS "chmod", @lib$+"../bbcsdl", &1C0 TO recoveryResult%
IF recoveryResult% THEN ERROR 254,"Cannot restore the preview child interpreter"
`;

// The standard preview opens a 960×600 display. Click the File name field
// in the centred Load File dialog.
export const chooserFilename = 'chooser file.bbc';
export const chooserRemark = ' loaded from the chooser';
export const chooserSetup = 'probeStage%=60:chooserDue%=0';
export const chooserInput = `IF TIME<chooserDue% THEN IF probeStage%>=60 THEN ENDPROC
CASE probeStage% OF
WHEN 60:
IF a%(0)=0 THEN PROCprobeEvent(&300,108,&C0,""):probeStage%=61:chooserDue%=TIME+25
ENDPROC
WHEN 61:
PROCprobeEvent(&401,407,485,""):probeStage%=62:chooserDue%=TIME+18
ENDPROC
WHEN 62:
PROCprobeEvent(&303,0,0,"${chooserFilename}"):probeStage%=63:chooserDue%=TIME+18
ENDPROC
WHEN 63:
OSCLI "SCREENSAVE load-file.bmp"
PROCprobeEvent(&300,13,0,""):probeStage%=64:chooserDue%=TIME+20
ENDPROC
WHEN 64:
IF a%(0)=0 THEN probeStage%=0
ENDPROC
ENDCASE`;

// Open Utilities and invoke its first add-in by its menu accelerator.
export const addinInput = readyFile => `CASE probeStage% OF
WHEN 0:
IF a%(0)=0 THEN PROCprobeEvent(&401,121,9,""):probeStage%=1
WHEN 1:
IF a%(0)=4 THEN
OSCLI "SCREENSAVE utilities.bmp"
PROCprobeEvent(&303,0,0,"1"):probeStage%=2
ENDIF
WHEN 2:
IF a%(0)=0 THEN
SYS "access","${readyFile}",0 TO probeFile%
IF probeFile%=0 THEN PROCprobeEvent(&401,17,9,""):probeStage%=3
ENDIF
WHEN 3:
IF a%(0)=4 THEN
OSCLI "SCREENSAVE addin-quit.bmp"
PROCprobeEvent(&303,0,0,"x"):probeStage%=4
ENDIF
ENDCASE`;
