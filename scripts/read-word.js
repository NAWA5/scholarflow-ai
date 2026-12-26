import {unzipSync} from 'fflate';

// Read only the main document. Do not load linked content, media or macros.
export function readWord(buffer) {
  const path = "word/document.xml";
  const limit = 16 * 1024 * 1024;
  let found = false;
  const files = unzipSync(new Uint8Array(buffer), {
    filter(entry) {
      if (entry.name !== path) return false;
      if (found || entry.originalSize > limit) throw Error("Invalid document size");
      found = true;
      return true;
    }
  });
  const bytes = files[path];
  if (!bytes || bytes.length > limit) throw Error("Invalid document");
  const xml = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
  if (xml.includes("<!DOCTYPE")) throw Error("Unexpected DTD");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const ns = doc.documentElement.namespaceURI;
  if (doc.documentElement.localName !== "document" || doc.querySelector("parsererror")) throw Error("Invalid Word XML");
  const chunks = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node.namespaceURI !== ns) return NodeFilter.FILTER_SKIP;
      return ["del","moveFrom"].includes(node.localName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  while (walker.nextNode()) {
    const node = walker.currentNode;
    switch (node.localName) {
      case "p": chunks.push("\n\n"); break;
      case "cr": case "br": chunks.push("\n"); break;
      case "tab": chunks.push("\t"); break;
      case "t": chunks.push(node.textContent); break;
    }
  }
  return chunks.join("").trim();
}
