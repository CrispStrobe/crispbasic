#!/usr/bin/osascript
-- SPDX-License-Identifier: BSD-3-Clause
-- Format only an explicit selection. Never execute the selection as AppleScript.
on run
    if application "Microsoft Word" is not running then error "Open Word and select a line of BASIC first."
    with timeout of 10 seconds
        tell application "Microsoft Word"
            if (count of documents) = 0 then error "Open a document and select a line of BASIC first."
            set selectedRange to text object of selection
            set sourceLine to content of selectedRange as text
            my checkSelection(sourceLine)
            set name of font object of selectedRange to "CrispBASIC Word"
            activate
        end tell
    end timeout
end run

on checkSelection(sourceLine)
    if sourceLine ends with return and (length of sourceLine) > 1 then set sourceLine to text 1 thru -2 of sourceLine
    if sourceLine contains return or sourceLine contains linefeed or sourceLine contains (character id 11) then error "Select only one BASIC line."
    ignoring case, white space
        if not (sourceLine starts with "PRINT" or sourceLine starts with "FORI=" or sourceLine starts with "A=" or sourceLine starts with "B=") then error "Select one complete BASIC line in Word, such as PRINT;6*7."
    end ignoring
end checkSelection
