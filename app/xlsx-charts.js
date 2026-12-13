'use strict';
// Adds native Excel charts to the Dashboard of the Excel copy. ExcelJS can't write charts, so the
// chart parts are added to the finished file. Charts read the Dashboard's own cells, so they follow
// the month picked at the top.
(function (root) {
  const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_DRAWING = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing';
  const REL_CHART = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart';
  const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fill = hex => `<c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></c:spPr>`;
  const line = hex => `<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill><a:round/></a:ln></c:spPr>`;
  const titleX = t => `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="0A4A45"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="en-US" sz="1200" b="1"><a:solidFill><a:srgbClr val="0A4A45"/></a:solidFill></a:rPr><a:t>${xml(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`;
  const ref = (kind, f) => kind === 'str' ? `<c:strRef><c:f>${xml(f)}</c:f></c:strRef>` : `<c:numRef><c:f>${xml(f)}</c:f></c:numRef>`;
  const axes = (catFmt, valFmt, horiz) => `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/>${catFmt ? `<c:numFmt formatCode="${xml(catFmt)}" sourceLinked="0"/>` : ''}<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr><c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3EAE8"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${xml(valFmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr><c:crossAx val="5001"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  const space = (body, legend) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}"><c:roundedCorners val="0"/><c:chart>${body}${legend ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="D9E2E0"/></a:solidFill></a:ln></c:spPr></c:chartSpace>`;

  function charts(rows, money) {
    const D = (c, a, b) => `Dashboard!$${c}$${a}:$${c}$${b}`;
    const [m0, m1] = rows.month, [b0, b1] = rows.budget, [w0, w1] = rows.cats;
    const colSer = (i, name, cat, val, hex) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${xml(name)}</c:v></c:tx>${fill(hex)}<c:invertIfNegative val="0"/><c:cat>${ref('num', cat)}</c:cat><c:val>${ref('num', val)}</c:val></c:ser>`;
    const a = space(titleX('Income and spending by month') + `<c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
      colSer(0, 'Income', D('B', m0, m1), D('C', m0, m1), '1FA39C') + colSer(1, 'Spending', D('B', m0, m1), D('D', m0, m1), 'E8684F') +
      `<c:gapWidth val="60"/><c:overlap val="-10"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>${axes('mmm yy', money)}</c:plotArea>`, true);
    const b = space(titleX('Top spending in the month shown') + `<c:plotArea><c:layout/><c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
      `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Spent</c:v></c:tx>${fill('12807A')}<c:invertIfNegative val="0"/><c:cat>${ref('str', D('H', b0, b0 + 9))}</c:cat><c:val>${ref('num', D('J', b0, b0 + 9))}</c:val></c:ser>` +
      `<c:gapWidth val="50"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>${axes('', money, true)}</c:plotArea>`, false);
    const c = space(titleX('Savings by month') + `<c:plotArea><c:layout/><c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>` +
      `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Savings</c:v></c:tx>${line('0A4A45')}<c:marker><c:symbol val="circle"/><c:size val="6"/>${fill('0A4A45')}</c:marker><c:cat>${ref('num', D('B', m0, m1))}</c:cat><c:val>${ref('num', D('E', m0, m1))}</c:val><c:smooth val="0"/></c:ser>` +
      `<c:ser><c:idx val="1"/><c:order val="1"/><c:tx><c:v>Invested</c:v></c:tx>${line('5C6BC0')}<c:marker><c:symbol val="circle"/><c:size val="5"/>${fill('5C6BC0')}</c:marker><c:cat>${ref('num', D('B', m0, m1))}</c:cat><c:val>${ref('num', D('G', m0, m1))}</c:val><c:smooth val="0"/></c:ser>` +
      `<c:marker val="1"/><c:axId val="5001"/><c:axId val="5002"/></c:lineChart>${axes('mmm yy', money)}</c:plotArea>`, true);
    const pts = ['0A4A45', '12807A', '1FA39C', '6CC5BC', 'E8684F', 'F2A633', '5C6BC0', '9AA9A6', 'B5D8D3', 'F7C9BC'].map((h, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${fill(h)}</c:dPt>`).join('');
    const d = space(titleX('Where the money went, whole period') + `<c:plotArea><c:layout/><c:doughnutChart><c:varyColors val="1"/>` +
      `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Spent</c:v></c:tx>${pts}<c:cat>${ref('str', D('B', w0, w0 + 9))}</c:cat><c:val>${ref('num', D('D', w0, w0 + 9))}</c:val></c:ser>` +
      `<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart></c:plotArea>`, true);
    return [a, b, c, d];
  }

  const anchor = (i, col, row, w, h) => `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${col + w}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row + h}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" xmlns:r="${NS_R}" r:id="rIdC${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;

  async function addCharts(JSZip, buf, rows, opts) {
    if (!rows) return buf;
    const zip = await JSZip.loadAsync(buf);
    const wbXml = await zip.file('xl/workbook.xml').async('string');
    const sm = wbXml.match(/<sheet [^>]*name="Dashboard"[^>]*r:id="([^"]+)"/) || wbXml.match(/<sheet [^>]*r:id="([^"]+)"[^>]*name="Dashboard"/);
    if (!sm) return buf;
    const wbRels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const tm = wbRels.match(new RegExp(`<Relationship [^>]*Id="${sm[1]}"[^>]*Target="([^"]+)"`)) || wbRels.match(new RegExp(`<Relationship [^>]*Target="([^"]+)"[^>]*Id="${sm[1]}"`));
    if (!tm) return buf;
    const sheetPath = 'xl/' + tm[1].replace(/^\/?xl\//, '').replace(/^\//, '');
    const sheetName = sheetPath.split('/').pop();
    const relsPath = `xl/worksheets/_rels/${sheetName}.rels`;
    let sheet = await zip.file(sheetPath).async('string');
    if (/<drawing /.test(sheet)) return buf;
    let n = 1; while (zip.file(`xl/drawings/drawing${n}.xml`)) n++;
    let k = 1; while (zip.file(`xl/charts/chart${k}.xml`)) k++;
    const list = charts(rows, opts.money);
    const place = [[14, 3, 10, 17], [14, 21, 10, 17], [14, 39, 10, 17], [14, 57, 10, 18]];
    zip.file(`xl/drawings/drawing${n}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS_A}">${list.map((_, i) => anchor(i, ...place[i])).join('')}</xdr:wsDr>`);
    zip.file(`xl/drawings/_rels/drawing${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((_, i) => `<Relationship Id="rIdC${i + 1}" Type="${REL_CHART}" Target="../charts/chart${k + i}.xml"/>`).join('')}</Relationships>`);
    list.forEach((x, i) => zip.file(`xl/charts/chart${k + i}.xml`, x));
    let rels = zip.file(relsPath) ? await zip.file(relsPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    rels = rels.replace('</Relationships>', `<Relationship Id="rIdFtDrawing" Type="${REL_DRAWING}" Target="../drawings/drawing${n}.xml"/></Relationships>`);
    zip.file(relsPath, rels);
    if (!/xmlns:r=/.test(sheet.slice(0, 600))) sheet = sheet.replace('<worksheet ', `<worksheet xmlns:r="${NS_R}" `);
    const tag = '<drawing r:id="rIdFtDrawing"/>';
    // <drawing> comes after the page settings and before the sheet-level extras. Search only after
    // <pageMargins>, because conditional formats earlier in the sheet carry their own <extLst>.
    const from = Math.max(0, sheet.indexOf('<pageMargins'));
    const at = ['<legacyDrawing', '<legacyDrawingHF', '<picture', '<oleObjects', '<controls', '<webPublishItems', '<tableParts', '<extLst'].map(t => sheet.indexOf(t, from)).filter(i => i >= 0);
    sheet = at.length ? sheet.slice(0, Math.min(...at)) + tag + sheet.slice(Math.min(...at)) : sheet.replace('</worksheet>', tag + '</worksheet>');
    zip.file(sheetPath, sheet);
    let ct = await zip.file('[Content_Types].xml').async('string');
    const over = `<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` + list.map((_, i) => `<Override PartName="/xl/charts/chart${k + i}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('');
    ct = ct.replace('</Types>', over + '</Types>');
    zip.file('[Content_Types].xml', ct);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  const api = { addCharts };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FTCharts = api;
})(typeof self !== 'undefined' ? self : this);
