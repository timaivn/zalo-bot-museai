/**
 * Công cụ tra cứu công khai (P2) — gọi thẳng API/web công khai, KHÔNG qua
 * Hermes core. Bản gốc (hermes-plugin/zalo_tools/tools.py) dùng
 * `_core("web_search")` / `_core("web_extract")` của Hermes — hai hàm đó
 * không có trong adapter này, nên cài lại bằng đường trực tiếp:
 * - zalo_web_search: DuckDuckGo lite (HTML, không khoá).
 * - zalo_web_read: fetch thẳng URL công khai + bóc chữ (đường dự phòng
 *   `media.read_web_page` của bản gốc).
 * - zalo_academic_search / zalo_weather / zalo_exchange_rate /
 *   zalo_dictionary / zalo_species: cùng endpoint công khai không khoá
 *   như module `academic.py` / `open_data.py` của bản gốc (PubMed,
 *   Crossref, OpenAlex, arXiv, Europe PMC, CORE, DOAJ, Open-Meteo,
 *   Frankfurter, Currency-api, Free Dictionary, Wiktionary,
 *   iNaturalist, GBIF).
 *
 * Chỉ đọc. Không nhận URL tuỳ ý ngoài zalo_web_read (chỉ URL công cộng,
 * chặn localhost/IP nội bộ). Mọi lần gọi đều có timeout 20 giây (theo
 * bản gốc) và giới hạn dung lượng. Node 24 dùng proxy của máy qua
 * NODE_USE_ENV_PROXY=1 + biến môi trường https_proxy (đã kiểm chứng
 * fetch ra ngoài được ngày 09/11/2026).
 */

const UA = '2anh-zalo-bot/lookup (+https://github.com/luonghaianh1208/2anh-zalo-bot)';
const FETCH_TIMEOUT_MS = 20_000;
const MAX_BODY_BYTES = 3_000_000;
const MAX_TEXT_CHARS = 8000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { 'User-Agent': options.userAgent || UA, Accept: options.accept || 'application/json', ...(options.headers || {}) },
    });
    return res;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('dich vu tra loi cham qua 20 giay, thu lai sau');
    throw new Error('khong ket noi duoc dich vu, thu lai sau');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, options = {}) {
  const res = await fetchWithTimeout(url, options);
  if (res.status === 404) throw new Error(options.notFound || 'khong tim thay');
  if (res.status === 429) throw new Error('dich vu dang gioi han luot goi, thu lai sau it phut');
  if (!res.ok) throw new Error(`dich vu tra loi HTTP ${res.status}, thu lai sau`);
  const text = await res.text();
  if (text.length > MAX_BODY_BYTES) throw new Error('dich vu tra du lieu qua lon');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('dich vu tra du lieu hong, thu lai sau');
  }
}

async function fetchText(url, options = {}) {
  const res = await fetchWithTimeout(url, options);
  if (res.status === 404) throw new Error(options.notFound || 'khong tim thay');
  if (res.status === 429) throw new Error('dich vu dang gioi han luot goi, thu lai sau it phut');
  if (!res.ok) throw new Error(`dich vu tra loi HTTP ${res.status}, thu lai sau`);
  const text = await res.text();
  if (text.length > 500_000) throw new Error('trang qua lon, khong doc het duoc');
  return { text, contentType: res.headers.get('content-type') || '' };
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function htmlToText(html) {
  let t = String(html || '');
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<(noscript|template)[\s\S]*?<\/(noscript|template)>/gi, ' ');
  t = t.replace(/<[^>]+>/g, ' ');
  t = decodeEntities(t);
  return t.replace(/[ \t\r\n]+/g, ' ').trim();
}

function isPublicUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  // Chặn IP nội bộ / loopback / link-local.
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [, a, b] = v4.map(Number);
    if (a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) return false;
  }
  if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fd') || host.startsWith('fc')) return false;
  return true;
}

// ---------------------------------------------------------------------------
// zalo_web_search — tìm kiếm web công khai, không khoá. Bản gốc dùng Hermes
// core `web_search`; ở đây bóc HTML kết quả trực tiếp.
// Thử Bing trước, dự phòng DuckDuckGo lite. Đo 09/11/2026 trên VM này:
// - DuckDuckGo lite/html: IP egress bị chặn bot (trả trang thử thách
//   anomaly.js, 0 kết quả) — giữ làm dự phòng vì từ mạng khác vẫn chạy.
// - Mojeek: 403 "automated queries" — không dùng được.
// - Bing: chạy được (kiểm chứng với "python programming language" ra
//   đúng Python.org, Wikipedia...). Link kết quả của Bing là đường chuyển
//   hướng /ck/a?...&u=<base64url của URL thật> — giải mã tham số u.
// ---------------------------------------------------------------------------
function b64urlDecode(s) {
  const clean = String(s || '').replace(/[^A-Za-z0-9_-]/g, '');
  const pad = (-clean.length % 4 + 4) % 4;
  return Buffer.from(clean + '='.repeat(pad), 'base64').toString('utf8');
}

// Link kết quả của Bing là đường chuyển hướng /ck/a?...&u=<mã của URL thật>.
// Đo 09/11/2026: giá trị u luôn có tiền tố 2 ký tự "a1" rồi mới tới base64
// của URL (không đệm "=") — giải mã thẳng cho ra rác, bỏ 2 ký tự đầu mới
// đúng. Thử cả hai cách, nhận cách nào giải ra http.
function decodeBingRedirect(u) {
  for (const candidate of [u, u.slice(2)]) {
    try {
      const decoded = b64urlDecode(candidate);
      if (decoded.startsWith('http')) return decoded;
    } catch { /* thử cách sau */ }
  }
  return null;
}

function parseBingResults(html, n) {
  const results = [];
  const blocks = String(html).match(/<li class="b_algo"[\s\S]*?<\/li>/g) || [];
  for (const block of blocks) {
    if (results.length >= n) break;
    const h2 = block.match(/<h2><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>/);
    if (!h2) continue;
    const title = htmlToText(h2[2]).slice(0, 200);
    if (!title) continue;
    let href = decodeEntities(h2[1]);
    const u = href.match(/[?&]u=([A-Za-z0-9_-]+)/);
    if (u) {
      const decoded = decodeBingRedirect(u[1]);
      if (decoded) href = decoded;
    }
    // Link chuyển hướng giải mã không được thì bỏ (không đưa link Bing ra ngoài).
    if (!href.startsWith('http') || href.includes('bing.com/ck/a')) continue;
    const snip = block.match(/<div class="b_caption"><p[^>]*>([\s\S]*?)<\/p>/);
    results.push({ title, url: href, snippet: snip ? htmlToText(snip[1]).slice(0, 300) : '' });
  }
  return results;
}

function parseDdgLiteResults(html, n) {
  const results = [];
  const linkRe = /<a rel="nofollow" class="result__a" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const snipRe = /<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  const snippets = [...String(html).matchAll(snipRe)].map((m) => htmlToText(m[1]).slice(0, 300));
  let m;
  let i = 0;
  while ((m = linkRe.exec(String(html))) && results.length < n) {
    let href = decodeEntities(m[1]);
    const uddg = href.match(/[?&]uddg=([^&]+)/);
    if (uddg) {
      try { href = decodeURIComponent(uddg[1]); } catch { /* giữ nguyên */ }
    } else if (href.startsWith('//')) {
      href = `https:${href}`;
    }
    const title = htmlToText(m[2]).slice(0, 200);
    if (!title || !href.startsWith('http')) continue;
    results.push({ title, url: href, snippet: snippets[i] || '' });
    i++;
  }
  return results;
}

export async function lookupWebSearch({ query, limit = 5 }) {
  const q = String(query || '').trim();
  if (!q) throw new Error('can `query`');
  const n = Math.min(Math.max(Number(limit) || 5, 1), 10);
  // Bing trước.
  try {
    const { text } = await fetchText(`https://www.bing.com/search?q=${encodeURIComponent(q)}`, {
      accept: 'text/html',
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      notFound: 'khong tim thay ket qua',
    });
    const results = parseBingResults(text, n);
    if (results.length) return { results, source: 'Bing (bing.com)' };
  } catch { /* rơi xuống dự phòng */ }
  // Dự phòng: DuckDuckGo lite.
  try {
    const { text } = await fetchText(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(q)}`, {
      accept: 'text/html',
      notFound: 'khong tim thay ket qua',
    });
    const results = parseDdgLiteResults(text, n);
    if (results.length) return { results, source: 'DuckDuckGo lite (duckduckgo.com)' };
  } catch { /* bỏ qua */ }
  return { results: [], note: 'khong tim thay ket qua — thu tu khoa khac, ngan hon' };
}

// ---------------------------------------------------------------------------
// zalo_web_read — fetch thẳng URL công khai + bóc chữ. Bản gốc dùng Hermes
// core `web_extract`, dự phòng bằng `media.read_web_page` (tự tải) — ở đây
// chỉ còn đường tự tải, giữ nguyên các giới hạn: tối đa 5 URL, chỉ URL
// công cộng, tài liệu Google đổi sang đường /export.
// ---------------------------------------------------------------------------
export async function lookupWebRead({ urls, url }) {
  let raw = urls || (url ? [url] : []);
  if (typeof raw === 'string') raw = [raw];
  const list = (Array.isArray(raw) ? raw : []).map((u) => String(u || '').trim()).filter(Boolean);
  if (!list.length) throw new Error('can `url` hoac `urls`');
  const blocked = list.filter((u) => !isPublicUrl(u));
  if (blocked.length) {
    throw new Error(`chi doc duoc dia chi web cong cong (http/https), khong doc dia chi noi bo: ${blocked.slice(0, 3).join(', ')}`);
  }
  const pages = [];
  for (const u of list.slice(0, 5)) {
    try {
      // Tài liệu Google: đường /export cho văn bản thẳng (bản gốc cũng đổi sang /export).
      const doc = u.match(/^https:\/\/docs\.google\.com\/document\/d\/([^/]+)/);
      const sheet = u.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([^/]+)/);
      const slides = u.match(/^https:\/\/docs\.google\.com\/presentation\/d\/([^/]+)/);
      let fetchUrl = u;
      if (doc) fetchUrl = `https://docs.google.com/document/d/${doc[1]}/export?format=txt`;
      else if (sheet) fetchUrl = `https://docs.google.com/spreadsheets/d/${sheet[1]}/export?format=csv`;
      else if (slides) fetchUrl = `https://docs.google.com/presentation/d/${slides[1]}/export?format=txt`;
      const { text, contentType } = await fetchText(fetchUrl, { accept: 'text/html, text/plain, */*', notFound: 'trang khong ton tai (404)' });
      let body;
      if (/text\/html/.test(contentType)) body = htmlToText(text);
      else if (/text\//.test(contentType) || /json|xml/.test(contentType)) body = text.replace(/\s+/g, ' ').trim();
      else throw new Error('chi doc duoc trang web dang van ban');
      if (!body) throw new Error('trang khong co noi dung van ban doc duoc');
      pages.push({ url: u, text: body.slice(0, MAX_TEXT_CHARS), truncated: body.length > MAX_TEXT_CHARS });
    } catch (err) {
      pages.push({ url: u, error: err?.message || String(err) });
    }
  }
  if (pages.every((p) => p.error)) throw new Error(pages.map((p) => `${p.url}: ${p.error}`).join('; '));
  return { pages };
}

// ---------------------------------------------------------------------------
// zalo_academic_search — cùng endpoint công khai như module `academic.py`
// của bản gốc: PubMed (NCBI E-utilities), Crossref, OpenAlex, arXiv,
// Europe PMC, CORE, DOAJ, trích dẫn qua doi.org. Khoá CORE/OpenAlex là
// tuỳ chọn (đọc từ biến môi trường nếu có); không khoá vẫn chạy.
// NCBI cho ~3 yêu cầu/giây mỗi IP khi không khoá — giữ nhịp chung 0,4 giây
// giữa các lần gọi NCBI như bản gốc.
// ---------------------------------------------------------------------------
const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const CROSSREF = 'https://api.crossref.org';
const OPENALEX = 'https://api.openalex.org';
const CORE = 'https://api.core.ac.uk/v3';
const DOAJ = 'https://doaj.org/api/v4';
const DOAJ_UA = '2anh-zalo/academic (+https://github.com/luonghaianh1208)';
const ARXIV = 'https://export.arxiv.org/api/query';
const EUROPEPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const MAX_RESULTS = 10;
const ABSTRACT_MAX_CHARS = 2500;
const FULLTEXT_MAX_CHARS = 15000;
const CSL_STYLES = { apa: 'apa', ieee: 'ieee', vancouver: 'elsevier-vancouver', harvard: 'harvard-cite-them-right', chicago: 'chicago-author-date', mla: 'modern-language-association' };
const OPENALEX_ARXIV_SOURCE = 'S4306400194';

let ncbiLast = 0;
async function ncbi(path, params, accept = 'application/json') {
  const wait = 400 - (Date.now() - ncbiLast);
  if (wait > 0) await sleep(wait);
  ncbiLast = Date.now();
  const q = new URLSearchParams({ ...params, tool: '2anh-zalo-bot' }).toString();
  const res = await fetchWithTimeout(`${EUTILS}/${path}?${q}`, { accept });
  if (!res.ok) throw new Error(`NCBI tra loi HTTP ${res.status}, thu lai sau`);
  return res.text();
}

function stripXmlTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function cleanDoi(doi) {
  let d = String(doi || '').trim();
  for (const p of ['https://doi.org/', 'http://doi.org/', 'doi:', 'DOI:']) {
    if (d.startsWith(p)) d = d.slice(p.length);
  }
  if (!d.startsWith('10.')) throw new Error('DOI phai co dang 10.xxxx/…');
  return d;
}

function openalexAbstract(index) {
  if (!index) return '';
  const words = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const pos of positions) words.push([pos, word]);
  }
  return words.sort((a, b) => a[0] - b[0]).map(([, w]) => w).join(' ').slice(0, ABSTRACT_MAX_CHARS);
}

function openalexWork(it) {
  const best = it.best_oa_location || {};
  const source = ((it.primary_location || {}).source || {});
  return {
    doi: (it.doi || '').replace('https://doi.org/', '') || null,
    title: it.title,
    authors: (it.authorships || []).map((a) => (a.author || {}).display_name).slice(0, 6),
    venue: source.display_name,
    year: it.publication_year,
    cited_by: it.cited_by_count,
    open_access: (it.open_access || {}).oa_status,
    pdf: best.pdf_url,
    free_link: best.landing_page_url || null,
    url: it.doi || it.id,
  };
}

async function academicPubmed(query, limit, abstracts) {
  const ids = JSON.parse(await ncbi('esearch.fcgi', { db: 'pubmed', term: query, retmax: limit, retmode: 'json', sort: 'relevance' })).esearchresult.idlist;
  if (!ids || !ids.length) return [];
  const summ = JSON.parse(await ncbi('esummary.fcgi', { db: 'pubmed', id: ids.join(','), retmode: 'json' })).result;
  const texts = {};
  if (abstracts) {
    const xml = await ncbi('efetch.fcgi', { db: 'pubmed', id: ids.join(','), retmode: 'xml', rettype: 'abstract' }, 'application/xml');
    for (const art of xml.matchAll(/<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/g)) {
      const body = art[1];
      const pmid = (body.match(/<PMID[^>]*>(\d+)<\/PMID>/) || [])[1];
      const parts = [...body.matchAll(/<AbstractText(?: Label="([^"]*)")?>([\s\S]*?)<\/AbstractText>/g)]
        .map((m) => (m[1] ? `${m[1]}: ${stripXmlTags(m[2])}` : stripXmlTags(m[2])));
      if (pmid) texts[pmid] = parts.join('\n').slice(0, ABSTRACT_MAX_CHARS);
    }
  }
  return ids.map((pmid) => {
    const s = summ[pmid] || {};
    return {
      pmid,
      title: s.title,
      authors: (s.authors || []).map((a) => a.name).slice(0, 6),
      journal: s.fulljournalname || s.source,
      date: s.pubdate,
      doi: ((s.articleids || []).find((a) => a.idtype === 'doi') || {}).value || null,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      abstract: abstracts ? (texts[pmid] || '') : undefined,
    };
  });
}

async function academicCrossref(query, limit) {
  const q = new URLSearchParams({
    'query.bibliographic': query, rows: String(limit),
    select: 'DOI,title,author,container-title,issued,type,is-referenced-by-count',
  }).toString();
  const data = await fetchJson(`${CROSSREF}/works?${q}`);
  return (data.message.items || []).map((it) => {
    const date = ((it.issued || {})['date-parts'] || [[null]])[0];
    return {
      doi: it.DOI,
      title: (it.title || [''])[0],
      authors: (it.author || []).map((a) => `${a.given || ''} ${a.family || ''}`.trim()).slice(0, 6),
      venue: (it['container-title'] || [''])[0],
      year: date[0] || null,
      type: it.type,
      cited_by: it['is-referenced-by-count'],
      url: `https://doi.org/${it.DOI}`,
    };
  });
}

async function academicOpenalex(query, limit, abstracts, apiKey = '') {
  const params = new URLSearchParams({ search: query, 'per-page': String(limit) });
  if (apiKey) params.set('api_key', apiKey);
  const data = await fetchJson(`${OPENALEX}/works?${params.toString()}`);
  return (data.results || []).map((it) => {
    const item = openalexWork(it);
    if (abstracts) item.abstract = openalexAbstract(it.abstract_inverted_index);
    return item;
  });
}

async function academicArxiv(query, limit, abstracts, openalexKey = '') {
  const params = new URLSearchParams({ search_query: `all:${query}`, start: '0', max_results: String(limit), sortBy: 'relevance' }).toString();
  try {
    const { text } = await fetchText(`${ARXIV}?${params}`, { accept: 'application/atom+xml' });
    const out = [];
    for (const entry of text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const e = entry[1];
      const tag = (name) => stripXmlTags((e.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\/${name}>`)) || [])[1] || '');
      const absUrl = tag('id');
      const pdf = (e.match(/<link[^>]*title="pdf"[^>]*href="([^"]+)"/) || [])[1] || null;
      const authors = [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => stripXmlTags(m[1])).slice(0, 6);
      const item = {
        doi: tag('arxiv:doi') || null,
        title: tag('title'),
        authors,
        year: (tag('published') || '').slice(0, 4) || null,
        pdf,
        url: absUrl || null,
        preprint: true,
      };
      if (abstracts) item.abstract = tag('summary').slice(0, ABSTRACT_MAX_CHARS);
      out.push(item);
    }
    return out;
  } catch {
    // arXiv giới hạn lượt rất gắt — tra bản sao chỉ mục arXiv trên OpenAlex (bản gốc cũng làm vậy).
    const params2 = new URLSearchParams({ search: query, 'per-page': String(limit), filter: `primary_location.source.id:${OPENALEX_ARXIV_SOURCE}` });
    if (openalexKey) params2.set('api_key', openalexKey);
    const data = await fetchJson(`${OPENALEX}/works?${params2.toString()}`);
    return (data.results || []).map((it) => {
      const item = { ...openalexWork(it), preprint: true, via: 'OpenAlex (arXiv đang gioi han luot goi)' };
      if (abstracts) item.abstract = openalexAbstract(it.abstract_inverted_index);
      return item;
    });
  }
}

async function academicEuropepmc(query, limit, abstracts) {
  const params = new URLSearchParams({ query, format: 'json', pageSize: String(limit), resultType: abstracts ? 'core' : 'lite' }).toString();
  const data = await fetchJson(`${EUROPEPMC}?${params}`);
  return ((data.resultList || {}).result || []).map((it) => {
    const url = it.pmcid ? `https://europepmc.org/article/PMC/${it.pmcid}`
      : it.pmid ? `https://europepmc.org/article/MED/${it.pmid}`
      : it.doi ? `https://doi.org/${it.doi}` : null;
    const item = {
      doi: it.doi,
      title: stripXmlTags(it.title),
      authors: String(it.authorString || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
      journal: it.journalTitle || (((it.journalInfo || {}).journal || {}).title),
      year: it.pubYear,
      cited_by: it.citedByCount,
      open_access: it.isOpenAccess === 'Y',
      pmcid: it.pmcid,
      url,
    };
    if (abstracts) item.abstract = stripXmlTags(it.abstractText).slice(0, ABSTRACT_MAX_CHARS);
    return item;
  });
}

async function academicCore(query, limit, apiKey = '') {
  const params = new URLSearchParams({ q: query, limit: String(limit) }).toString();
  const data = await fetchJson(`${CORE}/search/works/?${params}`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
  });
  return (data.results || []).map((it) => ({
    doi: it.doi,
    title: it.title,
    authors: (it.authors || []).map((a) => a.name).slice(0, 6),
    venue: it.publisher,
    year: it.yearPublished,
    pdf: it.downloadUrl || null,
    url: it.id ? `https://core.ac.uk/works/${it.id}` : null,
    abstract: (it.abstract || '').slice(0, ABSTRACT_MAX_CHARS),
  }));
}

export async function lookupAcademic(args) {
  const action = String(args?.action || 'search');
  const openalexKey = process.env.OPENALEX_API_KEY || '';
  const coreKey = process.env.CORE_API_KEY || '';
  if (action === 'cite') {
    const doi = cleanDoi(args?.doi || '');
    const csl = CSL_STYLES[String(args?.style || 'apa').toLowerCase()];
    if (!csl) throw new Error(`kieu trich dan chi co: ${Object.keys(CSL_STYLES).join(', ')}`);
    const { text } = await fetchText(`https://doi.org/${encodeURIComponent(doi)}`, {
      accept: `text/x-bibliography; style=${csl}; locale=en-US`,
      notFound: 'khong tim thay (ma DOI sai?)',
    });
    return { citation: text.trim() };
  }
  if (action === 'find_pdf') {
    const doi = cleanDoi(args?.doi || '');
    const links = [];
    let title = null;
    let status = null;
    try {
      const params = new URLSearchParams();
      if (openalexKey) params.set('api_key', openalexKey);
      const work = await fetchJson(`${OPENALEX}/works/doi:${encodeURIComponent(doi)}${params.toString() ? `?${params}` : ''}`);
      title = work.title;
      status = (work.open_access || {}).oa_status;
      for (const loc of work.locations || []) {
        if (!loc.is_oa) continue;
        const url = loc.pdf_url || loc.landing_page_url;
        if (url && links.every((l) => l.url !== url)) {
          links.push({ url, is_pdf: Boolean(loc.pdf_url), version: loc.version, host: (loc.source || {}).display_name });
        }
      }
    } catch { /* không có trên OpenAlex thì thử CORE */ }
    try {
      const params = new URLSearchParams({ q: `doi:"${doi}"`, limit: '3' }).toString();
      const hits = await fetchJson(`${CORE}/search/works/?${params}`, {
        headers: coreKey ? { Authorization: `Bearer ${coreKey}` } : {},
      });
      for (const it of hits.results || []) {
        const url = it.downloadUrl;
        if (url && links.every((l) => l.url !== url)) links.push({ url, is_pdf: true, version: null, host: 'CORE' });
        title = title || it.title;
      }
    } catch { /* bỏ qua */ }
    return { doi, title, open_access: status, links: links.slice(0, 6) };
  }
  if (action === 'fulltext') {
    const ident = String(args?.doi || args?.query || '').trim();
    if (!ident) throw new Error('can `doi` hoac `query` (PMCID hoac DOI)');
    let uid;
    if (/^PMC\d+$/i.test(ident)) {
      uid = ident.slice(3);
    } else {
      const doi = cleanDoi(ident);
      const ids = JSON.parse(await ncbi('esearch.fcgi', { db: 'pmc', term: `"${doi}"[DOI]`, retmode: 'json' })).esearchresult.idlist;
      if (!ids || !ids.length) throw new Error('bai nay khong co toan van tren PubMed Central — thu action=find_pdf');
      uid = ids[0];
    }
    const xml = await ncbi('efetch.fcgi', { db: 'pmc', id: uid, retmode: 'xml' }, 'application/xml');
    const body = (xml.match(/<body>([\s\S]*?)<\/body>/) || [])[1];
    if (!body) throw new Error('PubMed Central khong cho tai toan van bai nay (nha xuat ban gioi han)');
    const paragraphs = [...body.matchAll(/<(title|p)>([\s\S]*?)<\/(?:title|p)>/g)]
      .map((m) => (m[1] === 'title' ? `## ${stripXmlTags(m[2])}` : stripXmlTags(m[2])))
      .filter(Boolean);
    const title = (xml.match(/<article-title>([\s\S]*?)<\/article-title>/) || [])[1];
    const text = paragraphs.join('\n');
    return { pmcid: `PMC${uid}`, title: title ? stripXmlTags(title) : null, url: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${uid}/`, text: text.slice(0, FULLTEXT_MAX_CHARS), truncated: text.length > FULLTEXT_MAX_CHARS };
  }
  if (action === 'journal') {
    const query = String(args?.query || '').trim();
    if (!query) throw new Error('can ISSN (vd. 1996-1073) hoac ten tap chi');
    const isIssn = query.length === 9 && query[4] === '-' && /^\d{7}$/.test(query.replace('-', ''));
    const q = isIssn ? `issn:${query.toUpperCase()}` : `bibjson.title:"${query}"`;
    const data = await fetchJson(`${DOAJ}/search/journals/${encodeURIComponent(q)}?pageSize=5`, { userAgent: DOAJ_UA });
    const out = (data.results || []).map((r) => {
      const b = r.bibjson || {};
      const apc = b.apc || {};
      return {
        title: b.title,
        exact_title: String(b.title || '').trim().toLowerCase() === query.toLowerCase(),
        issn: [b.pissn, b.eissn].filter(Boolean),
        publisher: (b.publisher || {}).name,
        peer_review: (b.editorial || {}).review_process,
        apc: apc.has_apc ? (apc.max || []).map((m) => `${m.price} ${m.currency}`) : 'khong thu phi',
        license: (b.license || []).map((lic) => lic.type),
        doaj_reviewed_after_2015: Boolean((r.admin || {}).ticked),
        in_doaj_since: (r.created_date || '').slice(0, 10),
        url: (b.ref || {}).journal,
      };
    });
    if (!isIssn) out.sort((a, b) => (b.exact_title ? 1 : 0) - (a.exact_title ? 1 : 0));
    return { query, in_doaj: isIssn ? Boolean(out.length) : out.some((j) => j.exact_title), journals: out };
  }
  // Mặc định: search.
  const query = String(args?.query || '').trim();
  if (!query) throw new Error('can `query` (tu khoa tieng Anh cho ket qua tot nhat)');
  const source = String(args?.source || 'pubmed');
  const limit = Math.min(Math.max(Number(args?.limit) || 5, 1), MAX_RESULTS);
  const abstracts = args?.abstracts !== false;
  let results;
  if (source === 'crossref') results = await academicCrossref(query, limit);
  else if (source === 'openalex') results = await academicOpenalex(query, limit, abstracts, openalexKey);
  else if (source === 'core') results = await academicCore(query, limit, coreKey);
  else if (source === 'arxiv') results = await academicArxiv(query, limit, abstracts, openalexKey);
  else if (source === 'europepmc') results = await academicEuropepmc(query, limit, abstracts);
  else results = await academicPubmed(query, limit, abstracts);
  if (!results.length) return { source, results: [], note: 'khong co bai nao — thu tu khoa tieng Anh khac, ngan hon' };
  return { source, results };
}

// ---------------------------------------------------------------------------
// zalo_weather / zalo_exchange_rate / zalo_dictionary / zalo_species —
// cùng endpoint công khai không khoá như module `open_data.py` của bản gốc.
// ---------------------------------------------------------------------------
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const FRANKFURTER = 'https://api.frankfurter.dev/v1';
const CURRENCY_API = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies',
  'https://latest.currency-api.pages.dev/v1/currencies',
];
const FREE_DICT = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const WIKTIONARY = 'https://en.wiktionary.org/api/rest_v1/page/definition';
const INATURALIST = 'https://api.inaturalist.org/v1/taxa/autocomplete';
const GBIF = 'https://api.gbif.org/v1/species/match';
const FRANKFURTER_CODES = new Set('AUD BGN BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'.split(' '));

const WMO_VI = {
  0: 'trời quang', 1: 'ít mây', 2: 'có mây', 3: 'nhiều mây, u ám', 45: 'sương mù', 48: 'sương mù đóng băng',
  51: 'mưa phùn nhẹ', 53: 'mưa phùn', 55: 'mưa phùn dày', 56: 'mưa phùn lạnh', 57: 'mưa phùn lạnh dày',
  61: 'mưa nhỏ', 63: 'mưa vừa', 65: 'mưa to', 66: 'mưa lạnh', 67: 'mưa lạnh to',
  71: 'tuyết nhẹ', 73: 'tuyết', 75: 'tuyết dày', 77: 'hạt tuyết', 80: 'mưa rào nhẹ', 81: 'mưa rào', 82: 'mưa rào rất to',
  85: 'mưa tuyết', 86: 'mưa tuyết dày', 95: 'dông', 96: 'dông kèm mưa đá', 99: 'dông mạnh kèm mưa đá',
};

export async function lookupWeather({ place, days = 3 }) {
  const name = String(place || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!name) throw new Error("can ten dia diem, vd. 'Ha Noi' hoac 'Da Lat'");
  const n = Math.min(Math.max(Number(days) || 3, 1), 7);
  const found = (await fetchJson(`${GEOCODE}?${new URLSearchParams({ name, count: '5', language: 'vi' })}`)).results || [];
  if (!found.length) throw new Error(`khong tim thay dia diem '${name}' — thu ten tinh/thanh pho, khong dau cung duoc`);
  const loc = found.find((r) => r.country_code === 'VN') || found[0];
  const params = new URLSearchParams({
    latitude: String(loc.latitude), longitude: String(loc.longitude),
    timezone: 'Asia/Ho_Chi_Minh', forecast_days: String(n),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max',
  }).toString();
  const data = await fetchJson(`${FORECAST}?${params}`);
  const cur = data.current || {};
  const daily = data.daily || {};
  const forecast = (daily.time || []).map((day, i) => {
    const pick = (key) => (daily[key] || [])[i];
    return {
      date: day, sky: WMO_VI[pick('weather_code')] || 'không rõ',
      min_c: pick('temperature_2m_min'), max_c: pick('temperature_2m_max'),
      rain_chance_pct: pick('precipitation_probability_max'), rain_mm: pick('precipitation_sum'),
      uv_max: pick('uv_index_max'),
    };
  });
  return {
    place: [loc.name, loc.admin1, loc.country].filter(Boolean).join(', '),
    now: {
      time: cur.time, sky: WMO_VI[cur.weather_code] || 'không rõ',
      temp_c: cur.temperature_2m, feels_like_c: cur.apparent_temperature,
      humidity_pct: cur.relative_humidity_2m, rain_mm: cur.precipitation,
      wind_kmh: cur.wind_speed_10m,
    },
    forecast,
    source: 'Open-Meteo (open-meteo.com)',
  };
}

export async function lookupExchangeRate({ base, target, amount = 1 }) {
  const b = String(base || '').trim().toUpperCase();
  const t = String(target || '').trim().toUpperCase();
  if (!/^[A-Za-z]{3}$/.test(b) || !/^[A-Za-z]{3}$/.test(t)) {
    throw new Error('ma tien te la 3 chu cai, vd. USD, VND, EUR, JPY, CNY, KRW');
  }
  const amt = Number(amount == null || amount === '' ? 1 : amount);
  if (!Number.isFinite(amt) || !(amt > 0 && amt < 1e15)) throw new Error('so tien phai lon hon 0');
  if (b === t) return { base: b, target: t, amount: amt, rate: 1.0, result: amt, date: null, source: '—' };
  // Frankfurter (ngân hàng trung ương châu Âu) không có VND.
  if (FRANKFURTER_CODES.has(b) && FRANKFURTER_CODES.has(t)) {
    const data = await fetchJson(`${FRANKFURTER}/latest?${new URLSearchParams({ base: b, symbols: t })}`);
    const rate = (data.rates || {})[t];
    if (rate != null) {
      return { base: b, target: t, amount: amt, rate, result: Math.round(amt * rate * 1e6) / 1e6, date: data.date, source: 'Frankfurter (frankfurter.dev, ty gia tham chieu ECB)' };
    }
  }
  let lastErr = null;
  for (const root of CURRENCY_API) {
    try {
      const data = await fetchJson(`${root}/${b.toLowerCase()}.json`, { notFound: `khong co ty gia cho ${b}` });
      const rate = (data[b.toLowerCase()] || {})[t.toLowerCase()];
      if (rate == null) throw new Error(`khong co ty gia ${b} → ${t}`);
      return { base: b, target: t, amount: amt, rate, result: Math.round(amt * rate * 1e6) / 1e6, date: data.date, source: 'Currency-api (github.com/fawazahmed0/exchange-api)' };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('khong lay duoc ty gia, thu lai sau');
}

function plainText(s) {
  return decodeEntities(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export async function lookupDictionary({ word, lang = 'en' }) {
  const w = String(word || '').replace(/\s+/g, ' ').trim();
  const lg = String(lang || 'en').trim().toLowerCase().slice(0, 8);
  if (!w || /[\x00-\x1f/\\?#]/.test(w) || w.length > 60) throw new Error('can mot tu hoac cum tu ngan (≤ 60 ky tu)');
  if (lg === 'en') {
    try {
      const entries = await fetchJson(`${FREE_DICT}/${encodeURIComponent(w)}`, { notFound: 'nf' });
      const meanings = [];
      const phonetics = [];
      let audio = null;
      for (const e of entries.slice(0, 2)) {
        for (const p of e.phonetics || []) {
          if (p.text) phonetics.push(p.text);
          audio = audio || p.audio || null;
        }
        for (const m of e.meanings || []) {
          meanings.push({
            part_of_speech: m.partOfSpeech,
            definitions: (m.definitions || []).slice(0, 3).map((d) => ({ definition: d.definition, example: d.example || null })),
            synonyms: (m.synonyms || []).slice(0, 6),
            antonyms: (m.antonyms || []).slice(0, 6),
          });
        }
      }
      return { word: w, lang: 'en', phonetic: [...new Set(phonetics)].slice(0, 3), audio, meanings: meanings.slice(0, 6), source: 'Free Dictionary (dictionaryapi.dev)' };
    } catch (err) {
      if (err?.message !== 'nf') throw err;
    }
  }
  const data = await fetchJson(`${WIKTIONARY}/${encodeURIComponent(w)}`, { notFound: `khong tim thay tu '${w}'` });
  const groups = data[lg] || (lg === 'en' ? [] : []);
  if (!groups.length) {
    const have = Object.keys(data).filter((k) => k !== 'other').sort().slice(0, 10);
    throw new Error(`Wiktionary khong co nghia '${lg}' cho '${w}'` + (have.length ? ` (co: ${have.join(', ')})` : ''));
  }
  const meanings = groups.slice(0, 5).map((g) => ({
    part_of_speech: g.partOfSpeech,
    definitions: (g.definitions || []).slice(0, 4)
      .map((d) => ({ definition: plainText(d.definition), example: plainText((d.examples || [''])[0]) || null }))
      .filter((d) => d.definition),
  }));
  return { word: w, lang: lg, meanings, url: `https://en.wiktionary.org/wiki/${encodeURIComponent(w)}`, source: 'Wiktionary (wiktionary.org)' };
}

export async function lookupSpecies({ name }) {
  const q = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!q) throw new Error("can ten loai, vd. 'sen', 'lotus', 'Nelumbo nucifera'");
  const params = new URLSearchParams({ q, locale: 'vi', per_page: '5' }).toString();
  const results = (await fetchJson(`${INATURALIST}?${params}`)).results || [];
  if (!results.length) {
    throw new Error(`khong tim thay loai '${q}' — doi sang ten khoa hoc (vd. Nelumbo nucifera) hoac ten tieng Anh roi tra lai`);
  }
  const t = results[0];
  const photo = t.default_photo || {};
  const out = {
    scientific_name: t.name,
    common_name_vi_or_en: t.preferred_common_name || t.english_common_name,
    rank: t.rank,
    observations: t.observations_count,
    extinct: t.extinct,
    photo: photo.medium_url || photo.url,
    photo_credit: photo.attribution,
    wikipedia: t.wikipedia_url,
    url: t.id ? `https://www.inaturalist.org/taxa/${t.id}` : null,
    other_matches: results.slice(1, 4).map((r) => `${r.name} (${r.preferred_common_name || r.rank})`),
    source: 'iNaturalist (inaturalist.org)',
  };
  try {
    const g = await fetchJson(`${GBIF}?${new URLSearchParams({ name: t.name || q })}`);
    if (g.matchType && g.matchType !== 'NONE') {
      out.classification = Object.fromEntries(['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'].filter((k) => g[k]).map((k) => [k, g[k]]));
      if (g.usageKey) out.gbif = `https://www.gbif.org/species/${g.usageKey}`;
      out.source += ' · GBIF (gbif.org)';
    }
  } catch { /* phân loại là phần thêm — thiếu thì vẫn trả phần iNaturalist */ }
  return out;
}
