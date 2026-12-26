const el = id => document.getElementById(id);
const labels = {
  backup:["نسخ احتياطي","Back up"], saveBackup:["تنزيل JSON","Download JSON"],
  backupInfo:["تتضمن النسخة نص البحث النشط وبياناته وسجلّه دون المرفقات. احفظ الملف في مكان آمن.","Includes the active paper, details and history without attachments. Store the file securely."],
  paperSearch:["بحث في أبحاثي","Find a paper"],downloadSource:["تنزيل الملف الأصلي","Download original"],
  missingSource:["الملف الأصلي غير متاح في هذا المتصفح","Original file unavailable in this browser"],
  metadataOnly:["الاسم فقط","Name only"],
  workspace: ["مساحة العمل","Workspace"], papers:["أبحاثي","My papers"], guide:["دليل الاستخدام","Guide"],
  new:["بحث جديد","New paper"], settings:["الإعدادات","Settings"], auto:["تنزيل ملف كل مرحلة عند إكمالها","Download each stage when completed"],
  privacy:["يُحفظ البحث في هذا المتصفح. استخدم النسخ الاحتياطي قبل مسح بيانات الموقع. تتطلب خدمات Gemini موافقتك قبل إرسال المحتوى، ويُرسل استعلام البحث أو المعرّف الرقمي إلى Crossref عند طلب التحقق.","Papers stay in this browser. Back up before clearing site data. Gemini requests require consent. Looking up references sends the query or DOI to Crossref."],
  intro:["أكمل المراحل بالترتيب، ويمكنك العودة لأي مرحلة مفتوحة. احفظ نسخة احتياطية من «أبحاثي» لنقل عملك إلى متصفح آخر.","Complete stages in order and revisit any unlocked stage. Export a backup from My papers to transfer your work."],
  ask:["اسأل المرشد","Ask the guide"],restore:["استعادة نسخة","Restore backup"],stages:["مراحل النشر","Publishing stages"],
  safe:["خصوصية بحثك","Research privacy"],device:["يُحفظ عملك محليًا على هذا الجهاز.","Your work is saved locally on this device."],
  saved:["حفظ تلقائي","Autosave"],upload:["رفع ملف","Upload file"],paste:["لصق النص","Paste text"],how:["كيف أبدأ؟","How to start"],
  drop:["اسحب ملف البحث وأفلته هنا","Drag and drop your manuscript here"],limit:["بحد أقصى 10 ميجابايت","Up to 10 MB"],
  browse:["تصفّح الملفات","Browse files"],local:["تتم قراءة ملفك داخل المتصفح دون رفعه إلى خادم.","Your file is read locally in your browser."],
  meta:["بيانات البحث","Paper details"],optional:["اختياري","Optional"],title:["عنوان البحث","Paper title"],own:["المجلة المستهدفة","Target journal"],
  select:["اعتماد المجلة","Select journal"],journalNote:["أو اختر من الأمثلة أدناه. تحقّق من النطاق والفهرسة والرسوم الحالية على موقع المجلة.","Or choose an example below. Confirm scope, indexing and fees with the journal."],
  noResults:["لا توجد نتائج. يمكنك إدخال اسم المجلة أعلاه.","No matches. Enter a custom journal above."],
  name:["أدخل اسم مجلة أخرى","Enter a custom journal"],search:["ابحث في القائمة بالاسم أو الناشر","Search list by name or publisher"],
  words:["كلمة","words"],remove:["فصل الملف","Detach file"],detach:["هل تريد حذف الملف المحلي والاحتفاظ بالنص المستخرج؟","Remove the local attachment and retain extracted text?"],
  pasteHint:["ألصق نص البحث هنا (20 حرفًا على الأقل)…","Paste at least 20 characters of your manuscript here…"],
  invalid:["اختر ملف DOCX أو TXT أو MD قابلًا للقراءة، حتى 10 ميجابايت ويحتوي على 20 إلى 350,000 حرف.","Choose a readable DOCX, TXT or MD up to 10 MB containing 20–350,000 characters."],
  replace:["سيؤدي تغيير الأصل إلى إعادة التحليل وإلغاء المراجعات والتعديلات السابقة. هل تريد المتابعة؟","Changing the original resets revisions and reviews. Continue?"],
  loading:["جارٍ قراءة الملف…","Reading file…"],ready:["تم استخراج النص. راجعه قبل المتابعة.","Text extracted. Review before continuing."],
  question:["اكتب سؤالك عن البحث…","Ask about your paper…"],close:["إغلاق","Close"],rename:["تعديل العنوان","Rename paper"]
};
const copy = key => labels[key][state.lang === "ar" ? 0 : 1];
function translateWorkspace(){
  document.querySelectorAll("[data-copy]").forEach(node => node.textContent = copy(node.dataset.copy));
  for (const [id,key] of Object.entries({settings:"settings",help:"guide",rename:"rename","source-help":"how","toggle-papers-btn":"papers","add-paper":"new","floating-chat-btn":"ask","close-chat-btn":"close","close-papers-btn":"close"})){
    el(id).setAttribute("aria-label",copy(key));
    el(id).title = copy(key);
  }
  document.querySelectorAll("[data-dismiss],[data-close-modal]").forEach(n=>n.setAttribute("aria-label",copy("close")));
  for(const [id,key] of Object.entries({"paper-search":"paperSearch","journal-name":"name","journal-search":"search","s1-original-text":"pasteHint","chat-input":"question"})){
    el(id).placeholder=copy(key);
    el(id).setAttribute("aria-label",copy(key));
  }
  for(const [id,ar,en] of [
    ["s5-running-input","العنوان المختصر","Running title"], ["rep-search-input","عنوان الدراسة","Study title"],
    ["rep-manual-cit","بيانات المرجع","Citation"],["ne-sec","القسم","Section"],["ne-orig","المقطع الأصلي","Original passage"],
    ["ne-rev","المقطع المعدّل","Revised passage"],["ne-reason","سبب التعديل","Reason"],["nr-cit","بيانات المرجع","Citation"],
    ["nr-doi","معرّف DOI (اختياري)","DOI (optional)"]
  ]){
    el(id).placeholder=state.lang==="ar"?ar:en;
    el(id).setAttribute("aria-label",el(id).placeholder);
  }
  document.title = "ScholarFlow | "+copy("workspace");
  updateAiStatusUI();
}
let visiblePaper, visibleStage;
function syncWorkspace(p){
  const fresh = visiblePaper !== p.id;
  if (fresh || visibleStage !== p.currentStage) {
    window.scrollTo(0,0);
    el("journal-search").value = "";
    el("journal-name").value = p.customJournal?.name || "";
    if (fresh) {
      el("paper-search").value = "";
      el("chat-input").value = "";
      for(const id of ["ne-sec","ne-orig","ne-rev","ne-reason","nr-cit","nr-doi"])el(id).value="";
      switchSource(!!p.originalText);
      document.querySelector(".metadata").open=false;
    }
    visiblePaper = p.id;
    visibleStage = p.currentStage;
  }
  el("active-paper-title").textContent = p.title.includes("ارفع ملف بحثك") ? copy("new") : p.title;
  el("paper-name").value = p.title.includes("ارفع ملف بحثك") ? "" : p.title;
  el("guide-title").textContent = STAGES[p.currentStage][state.lang];
  el("stage-actions").hidden = !p.originalText;
}
function journalCatalog(p){
  const list = JOURNALS_CATALOG.map(([id,name,publisher,url])=>({id,name,publisher,url}));
  if (p.customJournal) list.unshift({id:"custom",name:p.customJournal.name,publisher:""});
  return list;
}
function selectJournal(id){
  const p=getP();
  invalidateFrom(p,2);
  p.selectedJournalId=id;
  p.checklist.forEach(c=>c.ok=false);
  const name=journalCatalog(p).find(j=>j.id===id).name;
  logEvent(p,"journal","اعتماد "+name,"Selected "+name);
  save();render();
}
el("journal-form").onsubmit = e=>{
  e.preventDefault();
  const name=el("journal-name").value.trim();
  if(!name) return;
  getP().customJournal={id:"custom",name};
  el("journal-search").value="";
  selectJournal("custom");
};
el("journal-search").oninput=()=>renderStage3(getP());
el("help").onclick=el("source-help").onclick=()=>el("instructions").showModal();
el("settings").onclick=()=>el("preferences").showModal();
el("workspace").onclick=()=>{toggleChat(false);togglePapers(false);window.scrollTo(0,0)};
el("paper-search").oninput=()=>{renderPapersList();lucide.createIcons()};
el("browse").onclick=()=>togglePapers(true);
el("add-paper").onclick=()=>el("new-paper-btn").click();
el("header-chat-btn").onclick=()=>el("instructions").close();
document.querySelectorAll("[data-dismiss]").forEach(btn=>btn.onclick=()=>btn.closest("dialog").close());
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  const modal=document.querySelector('[id$="-modal"]:not(.hidden)');
  if(modal)modal.classList.add("hidden");
  else {toggleChat(false);togglePapers(false)}
});
function renamePaper(title){
  if (!title?.trim())return;
  const p=getP();
  p.title=title.trim().slice(0,300);
  p.titleEdited=true;
  save();render();
}
el("rename").onclick=()=>renamePaper(prompt(copy("title"),el("active-paper-title").textContent));
el("paper-name").onchange=e=>renamePaper(e.target.value);
function switchSource(text){
  el("from-file").hidden=text;
  el("from-text").hidden=!text;
  el("file-tab").setAttribute("aria-pressed",String(!text));
  el("text-tab").setAttribute("aria-pressed",String(text));
}
el("file-tab").onclick=()=>switchSource(false);
el("text-tab").onclick=()=>{switchSource(true);el("s1-original-text").focus()};
async function downloadOriginal(id){
  const db=await openDB();
  if(!db)return showToast(copy("missingSource"));
  const request=db.transaction("blobs").objectStore("blobs").get(id);
  request.onerror=()=>showToast(copy("missingSource"));
  request.onsuccess=()=>{
    const file=request.result;
    if(!file)return showToast(copy("missingSource"));
    const link=document.createElement("a");
    link.href=URL.createObjectURL(file.blob);
    link.download=file.name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
}
async function deleteAttachments(files){
  if(!files.length)return;
  const db=await openDB();
  if(!db)return;
  const store=db.transaction("blobs","readwrite").objectStore("blobs");
  files.forEach(f=>store.delete(f.id));
}
async function readManuscript(file,p){
  if(!/\.(docx|txt|md)$/i.test(file.name)||file.size>10*1024*1024)throw Error();
  showToast(copy("loading"));
  const text=await extractFileText(file);
  if(text.length<20 || text.length>350000 || text.includes("\0"))throw Error();
  const id=crypto.randomUUID();
  const storedInDb=await saveBlob(id,file);
  const previous=p.files;
  p.files=[{id,name:file.name,size:file.size,storedInDb}];
  autoAnalyzeRealManuscript(p,file.name,text);
  deleteAttachments(previous);
}
el("stage1-file-input").onchange=async e=>{
  const input=e.target, file=input.files[0], p=getP();
  input.value="";
  if(!file || (p.originalText && !confirm(copy("replace"))))return;
  input.disabled=true;
  try{
    await readManuscript(file,p);
    if(getP()===p)switchSource(true);
    save();render();showToast(copy("ready"));
  } catch { showToast(copy("invalid")); }
  finally {input.disabled=false}
};
for(const event of ["dragenter","dragleave","drop"]) el("drop").addEventListener(event,()=>el("drop").classList.toggle("over",event==="dragenter"));
el("s1-original-text").oninput=e=>{
  const p=getP(),text=e.target.value;
  if(p.maxUnlockedStage>0 && !confirm(copy("replace"))){ e.target.value=p.originalText;return }
  const oldTitle=p.title;
  autoAnalyzeRealManuscript(p,"",text);
  if (!p.titleEdited && !p.files.length && (oldTitle.includes("ارفع ملف بحثك") || p.autoTitle)) {
    p.autoTitle=true;
    p.title=text.trim().split("\n")[0].slice(0,100)||"ارفع ملف بحثك";
    p.runningTitle=p.title.slice(0,30);
  }
  save();render();
};
el("create-paper-btn").onclick=async e=>{
  const title=el("np-title").value.trim(),btn=e.currentTarget;
  if(!title){el("np-title").focus();showToast(copy("title"));return}
  const np=makeBlankPaper(title,el("np-disc").value,el("np-author").value,[]);
  np.titleEdited=true;
  btn.disabled=true;
  try{
    const file=el("np-file").files[0];
    if(file)await readManuscript(file,np);
    state.papers.unshift(np);state.activePaperId=np.id;
    ["np-title","np-disc","np-author","np-file"].forEach(id=>el(id).value="");
    el("np-file-lbl").textContent=I18N[state.lang].modal_pick_file;
    el("new-paper-modal").classList.add("hidden");
    save();render();togglePapers(false);
  } catch {showToast(copy("invalid"))}
  finally{btn.disabled=false}
};
togglePapers(false);
toggleChat(false);
applyI18n();
checkAiAvailability();
