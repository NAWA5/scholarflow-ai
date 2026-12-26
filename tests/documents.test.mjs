import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import mammoth from "mammoth";

const docs = vm.createContext({
  Blob, TextEncoder, Uint8Array,
  STAGES: Array(8),
  makeBlankPaper: title => ({title, runId:"RUN-2026-0002", id:"new", editDecisions:{}})
});
vm.runInContext(await readFile(new URL("../assets/documents.js", import.meta.url), "utf8"), docs);

test("Word export round-trips Arabic, English and special characters as OOXML", async () => {
  const word = docs.wordDocument("# مثال بالعربية\nSample p < 0.05 & x > 1\n3. النص العربي\u0000");
  const buffer = Buffer.from(await word.arrayBuffer());
  const text = await mammoth.extractRawText({buffer});
  assert.deepEqual(text.value.trim().split(/\n+/), ["مثال بالعربية", "Sample p < 0.05 & x > 1", "3. النص العربي"]);
  assert.equal(buffer.toString().match(/<w:bidi\/>/g).length, 2);
});

test("ZIP packages preserve binary Word data byte for byte", async () => {
  const inner = await docs.wordDocument("Data").arrayBuffer();
  const zip = docs.buildZipBlob([{name: "بحث.docx", content: new Uint8Array(inner)}]);
  const raw = Buffer.from(await zip.arrayBuffer());
  assert.equal(raw.readUInt32LE(0), 0x04034b50);
  const offset = 30 + raw.readUInt16LE(26);
  assert.deepEqual(raw.subarray(offset, offset + raw.readUInt32LE(18)), Buffer.from(inner));
});

test("final text keeps manuscript sections, replaces a revised abstract and avoids duplicated DOIs", () => {
  const text = docs.manuscriptText({
    title: "Study",
    revisedText: "Study\nAbstract\nOld text\nIntroduction\nFull text",
    abstractText: "New text", refAudit:[{citation:"Author 10.1234/abc", doi:"10.1234/abc"}]
  });
  assert.doesNotMatch(text, /Old text/);
  assert.match(text, /New text\nIntroduction\nFull text/);
  for (const part of ["Study","10.1234/abc","New text"]) assert.equal(text.split(part).length, 2);
});

test("backup restore creates a fresh identity, excludes external URLs and rejects malformed or unsafe fields", () => {
  const p = {
    id:"old", runId:"RUN-2026-0001", title:"Test", titleEdited:true,
    originalText:"Paper", revisedText:"Revised", abstractText:"", runningTitle:"",
    currentStage:1, maxUnlockedStage:1, completedStages:[0], criteria:{}, publishMeta:{},
    checklist:[{id:"c1",ok:true}], files:[{id:"foreign",name:"Paper.docx",size:100,storedInDb:true}],
    customJournal:{name:"Example", url:"javascript:alert(1)"},
    refAudit:[], editsData:[{id:"A1"}], editDecisions:{A1:"accepted"}, logs:[], chatHistory:[]
  };
  const restored = docs.restorePaper(JSON.stringify(p));
  assert.notEqual(restored.id, p.id);
  assert.notEqual(restored.runId, p.runId);
  assert.equal(restored.revisedText, "Revised");
  assert.equal(restored.editDecisions.A1, "accepted");
  assert.equal(restored.customJournal.url, undefined);
  assert.equal(restored.files[0].storedInDb, false);
  for (const mutation of [{currentStage:30},{checklist:[{id:'"><svg>'}]},{peerReview:{ranAt:"now",overallScore:"<img>"}}]) {
    assert.throws(() => docs.restorePaper(JSON.stringify({...p, ...mutation})));
  }
});
