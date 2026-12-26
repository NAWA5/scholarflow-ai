import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const script = await readFile(new URL("../assets/app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], {addEventListener() {}}]));
const workflow = vm.createContext({
  journalCatalog: () => [],
  document: {getElementById: id => elements.get(id), querySelectorAll: () => []},
  AbortSignal
});
vm.runInContext(script, workflow);

test("new papers start empty and uploading a file with no text cannot bypass extraction", () => {
  const p = workflow.makeCleanRealStarter();
  assert.equal(workflow.getOverallProgress(p), 0);
  p.files.push({name: "blank.docx"});
  assert.equal(workflow.getStageProgress(p, 0).ready, false);
  assert.equal(p.publishMeta.coi, "");
});

test("Arabic abstract and references are extracted without automatically verifying DOIs", () => {
  const p = workflow.makeCleanRealStarter();
  const manuscript = "الملخص\nدراسة العلاقة بين الوقت والجودة\nالمقدمة\nنص البحث\nالمراجع\n1. عنوان الدراسة. doi:10.1234/test.";
  workflow.autoAnalyzeRealManuscript(p, "paper.txt", manuscript);
  assert.equal(p.abstractText, "دراسة العلاقة بين الوقت والجودة");
  assert.equal(p.refAudit[0].doi, "10.1234/test");
  assert.equal(p.refAudit[0].status, "pending");
  assert.equal(workflow.getStageProgress(p, 3).ready, false);
  workflow.autoAnalyzeRealManuscript(p, "new.txt", "A new paper with no references.");
  assert.equal(p.abstractText, "");
  assert.equal(p.refAudit.length, 0);
});

test("decisions change the correct spans, survive offset changes and remain reversible", () => {
  const p = workflow.makeCleanRealStarter();
  const source = "هذا هذا البحث. The the results:Data. The the end.";
  workflow.autoAnalyzeRealManuscript(p, "", source);
  assert.equal(workflow.getStageProgress(p, 1).ready, false);
  const edits = [...p.editsData];
  edits.forEach(e => workflow.decideEdit(p, e.id, "accepted"));
  assert.equal(p.revisedText, "هذا البحث. The results: Data. The end.");
  assert.equal(workflow.getStageProgress(p, 1).ready, true);
  edits.reverse().forEach(e => workflow.decideEdit(p, e.id, "rejected"));
  assert.equal(p.revisedText, source);
  assert.equal(p.originalText, source);
});

test("overlapping repeated four-word windows count each repeated word once", () => {
  const repeated = workflow.analyzeSim({revisedText: "one two three four five. One two three four five."});
  assert.equal(repeated.score, 50);
  assert.equal(workflow.analyzeSim({revisedText: "In order to start"}).flagged[0].suggestion, "To");
});

test("local review checks evidence without scoring and is invalidated by changes", () => {
  const p = workflow.makeCleanRealStarter();
  workflow.autoAnalyzeRealManuscript(p, "", "Contact test@example.org about this manuscript.");
  p.peerReview = workflow.runLocalPeerReviewAudit(p);
  assert.equal(p.peerReview.mode, "local");
  assert.equal(p.peerReview.overallScore, null);
  assert.equal(p.peerReview.blindCheck.ok, false);
  assert.ok(p.peerReview.actionItems.length);
  p.maxUnlockedStage = 7;
  p.completedStages = [0,1,2,3,4,5,6];
  p.finalApproved = true;
  workflow.invalidateFrom(p, 3);
  assert.equal(p.maxUnlockedStage, 3);
  assert.equal(p.completedStages.length, 3);
  assert.equal(p.finalApproved, false);
  assert.equal(p.peerReview.ranAt, null);
});

test("Gemini review uses three specialist reports and rejects invalid scores", async () => {
  const p = workflow.makeCleanRealStarter();
  workflow.autoAnalyzeRealManuscript(p, "", "A manuscript for simulated peer review.");
  const calls = [];
  workflow.fetch = async (path, options) => {
    assert.equal(path, "/.netlify/functions/gemini");
    const payload = JSON.parse(options.body);
    assert.equal(payload.jsonMode, true);
    calls.push(payload);
    const outcome = calls.length === 4
      ? {decision: "Minor Revision", overallScore: 8, editorSummary: "Check a term."}
      : {score: 8, recommendation: "Minor Revision", strengths: [], major: [], minor: ["Clarify terminology."]};
    return Response.json({text: JSON.stringify(outcome)});
  };
  const report = await workflow.requestReview(p);
  assert.equal(report.mode, "gemini");
  assert.equal(report.reviewers.length, 3);
  assert.equal(report.actionItems.length, 3);
  assert.equal(JSON.parse(calls[3].prompt).reviewers.length, 3);
  workflow.fetch = async () => Response.json({text: JSON.stringify({score: 99})});
  await assert.rejects(workflow.requestReview(p), /Invalid review/);
});

test("Crossref errors cannot verify a DOI or force a replacement", async () => {
  workflow.showToast = workflow.render = workflow.save = () => {};
  const p = workflow.getP();
  const ref = workflow.makeReference(1, "Example 10.1234/abc");
  p.refAudit = [ref];
  workflow.fetch = async () => new Response(null, {status: 429});
  assert.equal(await workflow.verifyDoi(ref.id), false);
  assert.equal(ref.status, "pending");
  workflow.fetch = async () => new Response(null, {status: 404});
  await workflow.verifyDoi(ref.id);
  assert.equal(ref.status, "warn");
  workflow.fetch = async () => Response.json({message: {DOI: ref.doi, title: ["Published title"]}});
  await workflow.verifyDoi(ref.id);
  assert.equal(ref.status, "verified");
  assert.match(ref.note_en, /Published title/);
});

test("AI style suggestions cannot discard trailing text or replace reported numbers", async () => {
  workflow.showToast = workflow.render = workflow.save = () => {};
  const p = workflow.getP();
  const text = "The sample size was 29. " + "Manuscript text. ".repeat(2000) + "Final paragraph.";
  workflow.autoAnalyzeRealManuscript(p, "", text);
  p.currentStage = 3;
  vm.runInContext("aiState.configured = true", workflow);
  workflow.confirm = () => true;
  workflow.fetch = async (_, request) => {
    assert.equal(JSON.parse(request.body).prompt, text);
    return Response.json({text: JSON.stringify({edits: [
      {original: "The sample size was 29.", revised: "We sampled 30.", reason: "Wrong value"},
      {original: "Final paragraph.", revised: "Closing paragraph.", reason: "Style"}
    ]})});
  };
  await workflow.suggestEdits({}, true);
  assert.equal(p.revisedText, text.replace("Final paragraph.", "Closing paragraph."));
});

test("manual revisions carry through to the extracted sections without losing added sources", () => {
  const p = workflow.makeCleanRealStarter();
  const body = "Study\nAbstract\nThe original finding\nIntroduction\nBody\nReferences\n1. The original source";
  workflow.autoAnalyzeRealManuscript(p, "", body);
  p.refAudit.push(workflow.makeReference(2,"2. Manually added paper"));
  p.maxUnlockedStage = 7;
  p.finalApproved = true;
  p.checklist.forEach(c => c.ok = true);
  workflow.updateRevisedText(p, body.replaceAll("original","revised"));
  assert.equal(p.abstractText,"The revised finding");
  assert.equal(p.refAudit.length,2);
  assert.equal(p.refAudit[0].citation,"1. The revised source");
  assert.equal(p.refAudit[1].citation,"2. Manually added paper");
  assert.equal(p.finalApproved,false);
  assert.equal(p.maxUnlockedStage,3);
  assert.equal(p.checklist.some(c => c.ok),false);
});
