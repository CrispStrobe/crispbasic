#!/usr/bin/osascript
-- SPDX-License-Identifier: BSD-3-Clause
-- Format only an explicit selection. Never execute the selection as AppleScript.
on run
    if application id "MSWD" is not running then error "Open the worksheet and select a line of BASIC first."
    with timeout of 10 seconds
        tell application id "MSWD"
            if (count of documents) = 0 then error "Open a document and select a line of BASIC first."
            my applyLine(text object of selection)
            activate
        end tell
    end timeout
end run

on applyLine(selectedRange)
    tell application id "MSWD"
        set sourceLine to content of selectedRange as text
        my checkSelection(sourceLine)
        -- Edit only the affected characters, preserving fields and paragraph marks.
        set gaps to my gapPositions(sourceLine)
        repeat with pos in gaps
            set targetChar to character (contents of pos) of selectedRange
            if (id of (content of targetChar as text)) is not 160 then error "Check the selected spaces and try again."
            set content of targetChar to character id 8239
        end repeat
        set name of font object of selectedRange to "CrispBASIC Font"
    end tell
end applyLine

on gapPositions(sourceLine)
    set gaps to {}
    set codes to id of sourceLine as list
    repeat with i from 1 to count of codes
        if item i of codes is 160 then set end of gaps to i
    end repeat
    return gaps
end gapPositions

on checkSelection(sourceLine)
    if sourceLine ends with return and (length of sourceLine) > 1 then set sourceLine to text 1 thru -2 of sourceLine
    if sourceLine contains return or sourceLine contains linefeed or sourceLine contains (character id 11) then error "Select only one BASIC line."
    ignoring white space
        if sourceLine is "" then error "Select a BASIC program first."
    end ignoring
end checkSelection
