"""Browser smoke test. Requires Playwright, python-docx and Chromium."""
from io import BytesIO
from pathlib import Path
from shutil import which
from zipfile import ZipFile
import os
from docx import Document
from playwright.sync_api import sync_playwright

BASE = os.getenv("SCHOLARFLOW_URL", "http://127.0.0.1:8888")
SOURCE = """جودة التدريس
الملخص
هذا هذا البحث يدرس العلاقة بين التدريس والتعلم.
المقدمة
تمت مراجعة البيانات في عام 2025.
المراجع
1. دليل التعليم والتعلم. 2020."""
doc = Document()
doc.add_paragraph(SOURCE)
binary = BytesIO()
doc.save(binary)

def run(browser, mobile):
    page = browser.new_page(viewport={"width": 390 if mobile else 1366, "height": 830})
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.on("console", lambda msg: print(msg.text[:160]) if msg.type in ["error","warning"] else None)
    page.goto(BASE)
    def click(selector):
        page.locator(selector).click()
        assert not errors, errors
    def stage(n):
        page.wait_for_selector(f"#stage-panel-{n}:visible")
        assert not errors, errors
        assert page.evaluate("document.body.scrollWidth <= innerWidth"), n
        print("Stage", n+1, page.inner_text("#stage-title"))
    def advance(n):
        click("#complete-next-btn")
        stage(n)
    stage(0)
    assert page.inner_text("#top-overall-pct") == "0%"
    if mobile:
        click("#language")
        assert page.locator("html").get_attribute("dir") == "ltr"
        click("#text-tab")
        page.fill("#s1-original-text",SOURCE)
    else:
        page.set_input_files("#stage1-file-input",{"name":"test.docx","mimeType":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","buffer":binary.getvalue()})
        page.wait_for_selector("#s1-original-text:visible")
        with page.expect_download() as d:
            click("[data-original]")
        assert Path(d.value.path()).read_bytes() == binary.getvalue()
    assert "هذا هذا" in page.input_value("#s1-original-text")
    advance(1)
    click("#accept-all-edits-btn")
    advance(2)
    page.fill("#journal-name","Test Journal")
    click("#journal-form button")
    advance(3)
    assert "هذا هذا" not in page.input_value("#s4-text-input")
    click("#run-scan-btn")
    advance(4)
    assert page.locator("[data-rep-id]").count() == 1
    click("#check-all-ck-btn")
    advance(5)
    assert page.locator("#s6-diff-grid .diff-del").count() > 0
    click("#s6-approve-check")
    advance(6)
    click("#run-peer-review-btn")
    click("#pr-check-all-btn")
    advance(7)
    page.reload()
    stage(7)
    with page.expect_download() as z:
        click("#download-all-zip-btn")
    with ZipFile(z.value.path()) as bundle:
        docs = [name for name in bundle.namelist() if name.endswith(".docx")]
        assert len(docs)==8
        content = ["\n".join(p.text for p in Document(BytesIO(bundle.read(name))).paragraphs) for name in sorted(docs)]
        assert "هذا هذا" in content[0] and "هذا هذا" not in content[5]
        assert "Test Journal" in content[2]
    click("#toggle-papers-btn")
    click("#export-json-btn")
    with page.expect_download() as d:
        click("#export-dl")
    page.set_input_files("#import-json-input",{"name":"backup.json","mimeType":"application/json","buffer":Path(d.value.path()).read_bytes()})
    page.wait_for_function("document.getElementById('papers-count-badge').textContent==='2'")
    stage(7)
    click("#add-paper")
    page.fill("#np-title","Another paper")
    click("#create-paper-btn")
    stage(0)
    assert page.inner_text("#top-overall-pct") == "0%"
    page.set_input_files("#stage1-file-input",{"name":"bad.docx","mimeType":"application/octet-stream","buffer":b"not a document"})
    page.wait_for_function("document.getElementById('toast').textContent.includes('350,000')")
    assert page.locator("#complete-next-btn").get_attribute("aria-disabled")=="true"
    click("#toggle-papers-btn")
    page.fill("#paper-search","Another paper")
    assert page.locator("[data-pick-paper]").count()==1
    click("[data-del-paper]")
    click("#confirm-close-btn")
    click("#close-papers-btn")
    stage(7)
    click("#settings")
    click("#preferences [data-dismiss]")
    click("#help")
    click("#header-chat-btn")
    page.fill("#chat-input","How do I check references?")
    page.press("#chat-input","Enter")
    page.wait_for_selector("#chat-messages strong")
    assert not errors, errors
    page.close()

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=which("chromium"))
    run(browser,False)
    run(browser,True)
    browser.close()
