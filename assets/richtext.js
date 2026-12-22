// MindSpace — tiny, safe "chat formatting" renderer.
//
// The guide's replies may use a few simple marks so they read well in a chat
// bubble: paragraphs (blank line), **bold**, *italic*, and short "- " lists.
// Nothing else is interpreted. Everything is HTML-escaped FIRST and only then
// turned into a handful of known tags, so a model reply (or anyone who
// manages to steer it) can never inject markup, links, images or scripts.
(function (root) {
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inline(s) {
    return esc(s)
      .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, '$1<em>$2</em>');
  }

  const BULLET = /^\s*(?:[-*•])\s+(.*)$/;
  const NUMBERED = /^\s*\d{1,2}[.)]\s+(.*)$/;
  const HEADING = /^\s*#{1,6}\s+(.*)$/;

  function renderRich(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let para = [];
    let list = null; // { tag: 'ul'|'ol', items: [] }

    const flushPara = () => {
      if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>');
      para = [];
    };
    const flushList = () => {
      if (list) {
        out.push('<' + list.tag + '>' + list.items.map((i) => '<li>' + inline(i) + '</li>').join('') + '</' + list.tag + '>');
      }
      list = null;
    };

    for (const raw of lines) {
      if (!raw.trim()) { flushPara(); flushList(); continue; }
      let m;
      if ((m = raw.match(BULLET)) && !/^\s*\*\*/.test(raw)) {
        flushPara();
        if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; }
        list.items.push(m[1]);
      } else if ((m = raw.match(NUMBERED))) {
        flushPara();
        if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; }
        list.items.push(m[1]);
      } else if ((m = raw.match(HEADING))) {
        // No headings in a chat bubble: keep the words, drop the hashes.
        flushPara(); flushList();
        out.push('<p><strong>' + inline(m[1]).replace(/<\/?strong>/g, '') + '</strong></p>');
      } else {
        flushList();
        para.push(raw.trim());
      }
    }
    flushPara();
    flushList();
    return out.join('');
  }

  // For speech synthesis and the saved-history text: the same words with the
  // formatting marks removed, so the voice never says "asterisk asterisk".
  function stripRich(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/^\s*(?:[-*•])\s+/gm, '')
      .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '$1')
      .replace(/(^|[^*])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, '$1$2')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  const api = { renderRich, stripRich, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MindspaceRich = api;
})(typeof window !== 'undefined' ? window : globalThis);
