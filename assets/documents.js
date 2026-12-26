// Local document export, print and single-paper backup restore.
// All formats share the same text as the preview.
function docLabel(ar, en) {
  return state.lang === "ar" ? ar : en;
}

function citationText(ref) {
  const doi = ref.doi?.trim();
  return ref.citation + (doi && !ref.citation.toLowerCase().includes(doi.toLowerCase())
    ? ` https://doi.org/${doi}` : "");
}

function manuscriptText(p) {
  let text = p.revisedText.trim();
  const title = p.title.trim();
  const sections = [];
  if (title && !text.startsWith(title) && !text.startsWith(`# ${title}`)) sections.push(`# ${title}`);

  // Preserve unmatched manuscript text, including sections beyond the audit limit.
  const abstract = p.abstractText.trim();
  const heading = /(^|\n)[ \t]*(?:abstract|الملخص|ملخص|المستخلص)[ \t]*[:：\n]/i;
  const end = /\n[ \t]*(?:key\s*words|introduction|background|references|1\.|الكلمات المفتاحية|كلمات مفتاحية|المقدمة|مقدمة|المراجع)(?=\s|:|$)/i;
  const start = text.match(heading);
  if (abstract && !text.includes(abstract)) {
    if (!start) sections.push(`## ${lineIsRtl(abstract) ? "الملخص" : "Abstract"}\n${abstract}`);
    else {
      const offset = start.index + start[0].length;
      const body = text.slice(offset);
      const boundary = body.search(end);
      if (boundary >= 0) text = text.slice(0, offset).trimEnd() + "\n" + abstract + body.slice(boundary);
      // With ambiguous boundaries, preserve the manuscript and put the
      // separately edited abstract in the formatting report.
    }
  }
  const refs = /(?:^|\n)\s*(?:references|bibliography|works cited|المراجع|قائمة المراجع|المصادر والمراجع)\s*[:：\n]+/i;
  if (p.refAudit.length) {
    const extra = p.refAudit.filter(r => !text.includes(r.citation));
    if (extra.length) {
      if (!refs.test(text)) text += `\n\n## ${lineIsRtl(text) ? "المراجع" : "References"}`;
      const after = text.search(/\n\s*(?:appendix|acknowledg(?:e)?ments|الملاحق|شكر وتقدير)/i);
      const target = after > text.search(refs) ? after : text.length;
      text = text.slice(0, target) + "\n" + extra.map(citationText).join("\n") + text.slice(target);
    }
  }
  sections.push(text);
  return sections.join("\n\n");
}

function buildStageDoc(p, key) {
  const st = STAGES.find(s => s.key === key);
  const t = docLabel;
  const title = t(st.use_ar, st.use_en);
  const journal = journalCatalog(p).find(j => j.id === p.selectedJournalId);
  const report = [`# ${title}`, p.title];
  let body;
  switch (key) {
    case "upload":
      body = p.originalText;
      break;
    case "proofread":
      for (const e of p.editsData) {
        const decision = p.editDecisions[e.id];
        const status = decision === "accepted" ? t("قبول", "Accepted")
          : decision === "rejected" ? t("رفض", "Rejected") : t("قيد المراجعة", "Pending");
        report.push(`## ${e.section} · ${status}`,
          `${t("الأصل", "Original")}: ${e.original}\n${t("المقترح", "Suggestion")}: ${e.revised}\n${t(e.reason_ar, e.reason_en) || ""}`);
      }
      if (!p.editsData.length) report.push(t("لا توجد ملاحظات.", "No edits logged."));
      break;
    case "journal":
      report.push(`## ${journal?.name || t("لم تُحدّد مجلة", "No journal selected")}`,
        [p.criteria.discipline, p.criteria.indexing, p.criteria.maxApc].filter(Boolean).join(" · "),
        t("تحقق من الرسوم والفهرسة على موقع كل مجلة.", "Confirm fees and indexing with each journal."),
        ...journalCatalog(p).map(j => [j.name, j.publisher, j.q, j.apc].filter(Boolean).join(" · ")));
      break;
    case "plagiarism": {
      const scan = analyzeSim(p);
      report.push(`${t("تكرار داخلي", "Internal repetition")}: ${scan.score}% · ${scan.words} ${t("كلمة", "words")}`,
        t("يقتصر التحليل على المخطوطة دون مقارنة بمصادر خارجية.", "Only this manuscript was checked. External sources were not compared."),
        ...scan.flagged.map(f => `${f.matched} → ${f.suggestion}`));
      break;
    }
    case "format": {
      const m = p.publishMeta;
      report.push(p.runningTitle, p.abstractText,
        p.checklist.map(c => `[${c.ok ? "x" : " "}] ${t(c.ar, c.en)}`).join("\n"),
        t("## المراجع", "## References"),
        p.refAudit.map(r => `${citationText(r)} [${r.status}]`).join("\n"),
        t("## بيانات المؤلف والإفصاحات", "## Author and disclosures"),
        [m.author, m.email, m.affiliation, m.irb, m.coi, m.reviewers].filter(Boolean).join("\n"));
      break;
    }
    case "tracking":
      body = manuscriptText(p);
      break;
    case "peerreview": {
      const pr = ensurePeerReview(p);
      if (!pr.ranAt) {
        report.push(t("لم يُجرَ الفحص بعد.", "Review not run yet."));
        break;
      }
      report.push(pr.mode === "local" ? t("فحص محلي", "Local checks") : "Gemini",
        pr.decision, pr.overallScore == null ? "" : `${pr.overallScore}/10`, pr.editorSummary,
        ...(pr.blindCheck?.issues || []));
      for (const r of pr.reviewers) {
        report.push(`## ${r.role}`, r.score == null ? "" : `${r.score}/10`, r.recommendation);
        for (const [field, label] of [["strengths", t("نقاط القوة", "Strengths")],
          ["major", t("ملاحظات جوهرية", "Major comments")], ["minor", t("ملاحظات فرعية", "Minor comments")]]) {
          if (r[field]?.length) report.push(`### ${label}\n- ${r[field].join("\n- ")}`);
        }
      }
      if (pr.rebuttalText) report.push(t("## الردود", "## Responses"), pr.rebuttalText);
      break;
    }
    case "bundle":
      body = buildCoverLetter(p);
  }
  return {filename: `${p.runId}_${st.fileBase}`, title, body: body ?? report.filter(Boolean).join("\n\n")};
}

function lineIsRtl(line) {
  // First strong character determines paragraph direction, as in dir="auto".
  return /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line);
}

function paragraphLines(text) {
  return text.split(/\r\n?|\n/).map(line => {
    const heading = line.match(/^(#{1,3})\s+/);
    return {level: heading?.[1].length || 0, text: heading ? line.slice(heading[0].length) : line};
  });
}

// Pure-JS CRC32 & STORE ZIP creator
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function buildZipBlob(entries) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  entries.forEach(({ name, content }) => {
    const nameBytes = enc.encode(name);
    const dataBytes = content instanceof Uint8Array ? content : enc.encode(content);
    const crc = crc32(dataBytes);
    const lh = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true); lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(lh, 30).set(nameBytes);
    parts.push(new Uint8Array(lh), dataBytes);

    const ch = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true); cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(ch, 46).set(nameBytes);
    central.push(new Uint8Array(ch));
    offset += 30 + nameBytes.length + dataBytes.length;
  });
  let cdSize = 0;
  central.forEach(c => { cdSize += c.length; parts.push(c); });
  const end = new ArrayBuffer(22);
  const ev = new DataView(end);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  parts.push(new Uint8Array(end));
  return new Blob(parts, { type: "application/zip" });
}

// Minimal OPC package containing actual WordprocessingML, not renamed HTML.
function wordDocument(text) {
  const content = paragraphLines(text).map(({level, text}) => {
    const rtl = lineIsRtl(text);
    const size = [24, 36, 30, 26][level];
    const safe = text.replace(/[^\u0009\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<w:p><w:pPr>${level ? "<w:keepNext/>" : ""}${rtl ? "<w:bidi/>" : ""}
<w:spacing w:before="${level ? 180 : 0}" w:after="80" w:line="360" w:lineRule="auto"/>
<w:jc w:val="${rtl ? "right" : "left"}"/></w:pPr>
<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Arial"/>
${level ? '<w:b/><w:bCs/><w:color w:val="175D55"/>' : ""}
<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${rtl ? "<w:rtl/>" : ""}
</w:rPr><w:t xml:space="preserve">${safe}</w:t></w:r></w:p>`;
  }).join("");
  return buildZipBlob([
    {name: "[Content_Types].xml", content: `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`},
    {name: "_rels/.rels", content: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`},
    {name: "word/document.xml", content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${content}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>
<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
</w:sectPr></w:body></w:document>`}
  ]);
}

function triggerDownload(filename, content, ext) {
  let blob;
  if (ext === "doc" || ext === "docx") {
    ext = "docx";
    blob = new Blob([wordDocument(content)], {type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  } else {
    blob = content instanceof Blob ? content : new Blob([content],
      {type: ext === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8"});
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}.${ext}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

async function downloadAllZip() {
  const p = getP();
  const ar = state.lang === "ar";
  try {
    const docs = STAGES.map(stage => buildStageDoc(p, stage.key));
    const entries = await Promise.all(docs.map(async doc => ({
      name: doc.filename + ".docx",
      content: new Uint8Array(await wordDocument(doc.body).arrayBuffer())
    })));
    const note = ar
      ? "هذه حزمة عمل خاصة. راجع إخفاء الهوية والمراجع والجداول والتنسيق حسب تعليمات المجلة. لا ترفع الحزمة كاملة."
      : "Private working files. Review anonymity, references, tables and formatting against journal requirements. Do not submit this entire archive.";
    entries.push({name: "00_README.txt", content: ["\ufeff" + p.title, note,
      ...docs.map(doc => `${doc.filename}.docx\n${doc.title}`)].join("\n\n")});
    triggerDownload(p.runId + "_ScholarFlow", buildZipBlob(entries), "zip");
    showToast(ar ? "تم تجهيز ملفات Word ودليل الاستخدام" : "Word files and guide prepared");
  } catch {
    showToast(ar ? "تعذّر تجهيز الحزمة. نزّل ملفات المراحل منفردة." : "Could not prepare archive. Download files separately.");
  }
}

function printManuscript() {
  const sheet = document.createElement("article");
  sheet.id = "print-manuscript";
  const style = document.createElement("style");
  style.textContent = `
    #print-manuscript { display: none }
    @media print {
      @page { margin: 24mm; size: A4 }
      html, body { display: block !important; overflow: visible !important; height: auto !important }
      body > :not(#print-manuscript) { display: none !important }
      #print-manuscript { display:block; font:12pt/1.65 "Times New Roman", serif; color:black; overflow-wrap:anywhere }
      #print-manuscript p { margin:0 0 6pt; white-space:pre-wrap }
      #print-manuscript :is(h1,h2,h3) { font-weight:bold; break-after:avoid; margin-block:12pt 6pt; font-size:15pt }
    }`;
  for (const line of paragraphLines(manuscriptText(getP()))) {
    const para = document.createElement(line.level ? "h" + line.level : "p");
    para.dir = "auto";
    para.textContent = line.text;
    sheet.append(para);
  }
  document.head.append(style);
  document.body.append(sheet);
  try { window.print(); }
  finally { sheet.remove(); style.remove(); }
}

// Accept the existing single-paper JSON format. Only copy supported fields.
// Never reuse external identities, file handles, links or HTML attributes.
function restorePaper(raw) {
  function check(ok) { if (!ok) throw new Error("Invalid backup"); }
  function str(value) {
    check(typeof value === "string" && value.isWellFormed());
    return value;
  }
  function fields(obj, keys) {
    check(obj && typeof obj === "object" && !Array.isArray(obj));
    return Object.fromEntries(keys.split(" ").map(k => [k, str(obj[k] ?? "")]));
  }
  function list(items, map) {
    check(Array.isArray(items) && items.length <= 10000);
    return items.map(map);
  }
  function score(value) {
    check(value == null || (Number.isFinite(value) && value >= 0 && value <= 10));
    return value ?? null;
  }
  function stage(n) {
    check(Number.isInteger(n) && n >= 0 && n < STAGES.length);
    return n;
  }
  const data = JSON.parse(raw.trim());
  check(data && typeof data.runId === "string" && str(data.title).trim());
  const p = makeBlankPaper(data.title, "", "", []);
  p.originalText = str(data.originalText);
  p.revisedText = str(data.revisedText);
  p.titleEdited = !!data.titleEdited;
  p.abstractText = str(data.abstractText);
  p.runningTitle = str(data.runningTitle);
  if (data.coverLetter != null) p.coverLetter = str(data.coverLetter);
  p.currentStage = stage(data.currentStage);
  p.maxUnlockedStage = stage(data.maxUnlockedStage);
  check(p.currentStage <= p.maxUnlockedStage);
  p.completedStages = [...new Set(list(data.completedStages, stage))];
  p.criteria = fields(data.criteria, "discipline indexing maxApc dataYear");
  p.publishMeta = fields(data.publishMeta, "author email affiliation irb coi reviewers");
  if (data.customJournal) p.customJournal = {id:"custom", ...fields(data.customJournal, "name publisher q index apc speed")};
  if (data.selectedJournalId != null) p.selectedJournalId = str(data.selectedJournalId);
  if (data.qFilter) p.qFilter = str(data.qFilter);
  p.finalApproved = data.finalApproved === true;
  p.checklist = list(data.checklist, c => {
    check(/^c[0-9]+$/.test(str(c.id)));
    return {...fields(c, "id ar en"), ok: c.ok === true};
  });
  p.refAudit = list(data.refAudit, (r, i) => ({
    ...fields(r, "id status title_ar title_en citation doi note_ar note_en"), num: i + 1
  }));
  p.editsData = list(data.editsData, e => {
    const edit = fields(e, "id agent section original revised reason_ar reason_en");
    if (Number.isSafeInteger(e.start) && e.start >= 0) edit.start = e.start;
    check(/^[a-z0-9_-]+$/i.test(edit.id) && !Object.hasOwn(Object.prototype, edit.id));
    const value = data.editDecisions?.[edit.id];
    if (value === "accepted" || value === "rejected") p.editDecisions[edit.id] = value;
    return edit;
  });
  if (data.plagiarism?.scannedAt) {
    p.plagiarism = {scannedAt: str(data.plagiarism.scannedAt), score: analyzeSim(p).score};
  }
  p.logs = list(data.logs, entry => fields(entry, "ts stage msg_ar msg_en"));
  p.chatHistory = list(data.chatHistory, entry => fields(entry, "role text text_ar text_en"));
  // The backup contains text and file metadata only. The user's original
  // binary attachments remain on their original device.
  p.files = list(data.files, (file, i) => ({
    id: `${p.id}-file-${i}`, name: str(file.name),
    size: Number.isSafeInteger(file.size) ? file.size : 0, storedInDb: false
  }));
  const pr = data.peerReview;
  if (pr?.ranAt) {
    p.peerReview = {
      ...fields(pr, "ranAt mode decision editorSummary rebuttalText"),
      overallScore: score(pr.overallScore),
      customReply: pr.customReply === true,
      blindCheck: checkDoubleBlindLeak(p),
      reviewers: list(pr.reviewers, r => ({
        ...fields(r, "role recommendation"), score: score(r.score),
        strengths: list(r.strengths || [], str), major: list(r.major || [], str), minor: list(r.minor || [], str)
      })),
      actionItems: list(pr.actionItems, a => ({
        ...fields(a, "id severity reviewer comment suggestedFix"), done: a.done === true
      }))
    };
  }
  return p;
}

function setupDocumentActions() {
  const byId = id => document.getElementById(id);
  byId("s6-print-btn").addEventListener("click", printManuscript);
  const cover = byId("cover-letter-box");
  cover.addEventListener("input", () => {
    getP().coverLetter = cover.value;
    save();
  });
  const resetLetter = document.createElement("button");
  resetLetter.type = "button";
  resetLetter.className = "text-xs text-teal-800 font-bold";
  const updateLabel = () => { resetLetter.textContent = docLabel("إعادة إنشاء الخطاب من البيانات", "Rebuild letter from details"); };
  updateLabel();
  new MutationObserver(updateLabel).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  resetLetter.addEventListener("click", () => {
    const p = getP();
    if (p.coverLetter != null && !confirm(docLabel("هل تريد استبدال تعديلات الخطاب؟", "Replace your manual letter edits?"))) return;
    delete p.coverLetter;
    cover.value = buildCoverLetter(p);
    save();
  });
  cover.after(resetLetter);

  const input = byId("import-json-input");
  byId("import-json-btn").addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast(docLabel("الحد الأقصى للنسخة الاحتياطية 8 ميغابايت.", "Backup exceeds 8 MB."));
      return;
    }
    let p;
    try { p = restorePaper(await file.text()); }
    catch {
      showToast(docLabel("اختر نسخة JSON صالحة من ScholarFlow.", "Choose a valid ScholarFlow JSON backup."));
      return;
    }
    const previous = state.activePaperId;
    state.papers.unshift(p);
    state.activePaperId = p.id;
    if (!save()) {
      state.papers.shift();
      state.activePaperId = previous;
      save();
      showToast(docLabel("تعذّرت الاستعادة. تحقق من مساحة التخزين.", "Restore failed. Check browser storage."));
      return;
    }
    render();
    togglePapers(false);
    byId("export-modal").classList.add("hidden");
    showToast(docLabel("استُعيد البحث كنسخة مستقلة دون الملفات الأصلية.", "Restored a separate copy without binary attachments."));
  });
}

if (typeof document !== "undefined") setupDocumentActions();
