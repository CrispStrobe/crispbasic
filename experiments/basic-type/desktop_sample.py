"""Generate an editable document. All examples contain only BASIC source."""
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED
from pathlib import Path

DEST = Path(__file__).resolve().parents[2] / '.build' / 'basic-type'
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types'
RELS = 'http://schemas.openxmlformats.org/package/2006/relationships'
FAMILY = 'CrispBASIC Font'
SAMPLES = ['PRINT;6*7', 'PRINT;12*12', 'PRINT;2+3*4',
           'X=12:Y=13:PRINT;X*Y', 'FOR I=1 TO 9:S=S+I:NEXT I:PRINT ;S', 'PRINT "Hello BASIC"']


def paragraph(text, font='Arial', size=23, color='19382E', space=160, shaded=False):
    fill = '<w:shd w:fill="E5F4EB"/>' if shaded else ''
    return f'''<w:p><w:pPr><w:spacing w:after="{space}"/>{fill}</w:pPr>
<w:r><w:rPr><w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}" w:eastAsia="{font}"/>
<w:noProof/><w:color w:val="{color}"/><w:sz w:val="{size}"/></w:rPr>
<w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'''


def sample():
    body = paragraph('CrispBASIC Font', size=48, space=180)
    body += paragraph('One program per paragraph', size=29, color='AB441B')
    body += paragraph('Install CrispBASIC Font and reopen this document. Each green line contains the same '
                      'code as the line above it. The font draws the result.')
    for program in SAMPLES:
        body += paragraph(program, 'Courier New', 22, space=55)
        body += paragraph(program, FAMILY, 32, '126046', space=200, shaded=True)
    body += paragraph('Try your own calculation', size=28, color='AB441B')
    body += paragraph('Type PRINT;9*8 in a regular font on its own line. Select the characters and choose '
                      'CrispBASIC Font. To edit, switch back to a regular font. Copying gives you the source.')
    body += paragraph('Keep each program in one paragraph with uniform formatting. '
                      'Separate statements with a colon. Try changing the upper limit of the FOR loop. '
                      'Use run.html for multiline BASIC.', size=21)
    return body


def worksheet():
    body = paragraph('CrispBASIC Font', size=48, space=180)
    body += paragraph('A calculation per line', size=29, color='AB441B')
    body += paragraph('Install CrispBASIC Font and reopen this worksheet. The first example below contains '
                      'PRINT;6*7 and displays 42. Click the empty green line underneath, '
                      'type PRINT;9*8 and press Return. You should see 72 and another green line.')
    body += paragraph('Try PRINT;2+3*4 or A=8:B=5:PRINT;A*B. Each paragraph starts fresh. '
                      'Switch a line to a regular font to see the code again.')
    # Resolve the family on a real run before inheriting it from the
    # paragraph style. Style-only documents can silently use a fallback.
    body += paragraph('PRINT;6*7', FAMILY, 36, '126046', shaded=True)
    body += ('<w:p><w:pPr><w:pStyle w:val="BasicLine"/></w:pPr>'
             '<w:r><w:t></w:t></w:r></w:p>')
    return body


LINE_STYLE = f'''<w:styles xmlns:w="{W}">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="BasicLine">
<w:name w:val="BASIC line"/><w:basedOn w:val="Normal"/><w:next w:val="BasicLine"/><w:qFormat/>
<w:pPr><w:shd w:fill="E5F4EB"/><w:spacing w:after="160"/></w:pPr>
<w:rPr><w:rFonts w:ascii="{FAMILY}" w:hAnsi="{FAMILY}" w:cs="{FAMILY}" w:eastAsia="{FAMILY}"/>
<w:noProof/><w:color w:val="126046"/><w:sz w:val="36"/></w:rPr>
</w:style></w:styles>'''


def write_document(path, *, sheet=False):
    def rel(tag, target):
        return (f'<Relationships xmlns="{RELS}"><Relationship Id="rId1" Type="{R}/{tag}" '
                f'Target="{target}"/></Relationships>')

    relationships = rel('settings', 'settings.xml')
    style_type = ''
    if sheet:
        style_type = '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
        relationships = relationships.replace('</Relationships>',
            f'<Relationship Id="rId2" Type="{R}/styles" Target="styles.xml"/></Relationships>')
    with ZipFile(path, 'w', ZIP_DEFLATED) as z:
        if sheet:
            z.writestr('word/styles.xml', LINE_STYLE)
        z.writestr('[Content_Types].xml', f'''<Types xmlns="{TYPES}">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>{style_type}</Types>''')
        z.writestr('_rels/.rels', rel('officeDocument', 'word/document.xml'))
        z.writestr('word/_rels/document.xml.rels', relationships)
        z.writestr('word/settings.xml', f'''<w:settings xmlns:w="{W}"><w:compat>
<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>
</w:compat></w:settings>''')
        z.writestr('word/document.xml', f'''<w:document xmlns:w="{W}"><w:body>{worksheet() if sheet else sample()}
<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:left="1100" w:top="980" w:right="1100" w:bottom="980"/>
</w:sectPr></w:body></w:document>''')


if __name__ == '__main__':
    DEST.mkdir(parents=True, exist_ok=True)
    write_document(DEST / 'CrispBASIC-Examples.docx')
    write_document(DEST / 'CrispBASIC-Worksheet.docx', sheet=True)
