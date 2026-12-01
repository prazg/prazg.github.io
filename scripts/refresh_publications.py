#!/usr/bin/env python3
"""
Automated Monthly Research Publications Harvester & Normalizer
Repository: https://prazg.github.io/ (Dr Prajwal Ghimire, @prazg)

Zero external dependencies (Python 3.12 standard library only).
Aggregates, disambiguates, deduplicates, and enriches publications across:
  1. OpenAlex REST API (Author ID A5038763964 — citation metrics, h-index, i10-index,
     DOIs, ResearchGate 10.13140/rg.* DOIs, Open Access PDFs, venues & co-authors)
  2. arXiv Atom API (author query + strict domain/co-author disambiguation)
  3. Europe PMC REST API (ORCID 0000-0003-2884-956X — PMIDs, PMCIDs, PubMed links)
  4. ORCID Public API (0000-0003-2884-956X — author-curated fallback records)

Generates:
  - data/publications.json       (canonical JSON dataset + sync metadata)
  - js/publicationsData.js       (zero-CORS browser-native ES module export)

Respects OpenAlex (https://help.openalex.org/) and arXiv
(https://info.arxiv.org/help/api/index.html) API terms of use.
"""

from __future__ import annotations

import calendar
import datetime as dt
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_JSON_PATH = ROOT / "data" / "publications.json"
JS_MODULE_PATH = ROOT / "js" / "publicationsData.js"

AUTHOR_CONFIG = {
    "name": "Dr Prajwal Ghimire",
    "orcid": "0000-0003-2884-956X",
    "openalexId": "A5038763964",
    "scopusId": "57203344813",
    "googleScholarId": "rugEagoAAAAJ",
    "profiles": {
        "googleScholar": "https://scholar.google.com/citations?user=rugEagoAAAAJ&hl=en",
        "researchGate": "https://www.researchgate.net/profile/Prajwal-Ghimire",
        "arxiv": "https://arxiv.org/search/?searchtype=author&query=Ghimire%2C+Prajwal",
        "orcid": "https://orcid.org/0000-0003-2884-956X",
        "openalex": "https://openalex.org/A5038763964",
        "kclPure": "https://kclpure.kcl.ac.uk/portal/en/persons/prajwal-ghimire/",
        "pubmed": "https://pubmed.ncbi.nlm.nih.gov/?term=Ghimire+Prajwal%5BAuthor%5D",
    },
}

USER_AGENT = "prazg-observatory-publications-sync/1.0 (+https://prazg.github.io/; mailto:prajwal.ghimire@crick.ac.uk)"

# Domain & verified co-author markers used strictly to disambiguate arXiv name queries
# (prevents same-name undergraduate CS authors from entering the bibliography).
ARXIV_DOMAIN_MARKERS = (
    "neurosurg",
    "glioma",
    "glioblastoma",
    "radiogenom",
    "radiomics",
    "brain",
    "cranial",
    "craniotomy",
    "surgical",
    "surgery",
    "digital health",
    "tumor",
    "tumour",
    "oncolog",
    "mri",
    "pathology",
    "clinical",
    "ashkan",
    "keyoumars",
    "booth",
    "modat",
    "shapey",
    "chari",
    "lavrador",
    "bhangoo",
    "vergani",
    "poudel",
    "naamii",
    "king's college",
    "crick",
)

# Noisy non-article artifacts to exclude (supplementary Figshare mirrors, errata, etc.)
EXCLUDED_DOI_PREFIXES = (
    "10.6084/m9.figshare.",
)

EXCLUDED_OPENALEX_TYPES = frozenset({"supplementary-materials", "erratum", "paratext"})

# Exclude known erroneous WoS auto-claim on ORCID unrelated to neurosurgery/medicine career
EXCLUDED_TITLE_SUBSTRINGS = (
    "herb-induced ventricular arrhythmia following ingestion of delphinium",
    "patient-reported outcome measures in neurosurgery: a review of the current literature (vol",
)

BOOK_SERIES_DOI_PREFIX = "10.1007/978-3-319-98234-2"


def http_get_text(url: str, accept: str = "application/json", timeout: int = 30) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": accept,
        },
    )
    last_err: Exception | None = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                charset = resp.headers.get_content_charset() or "utf-8"
                return resp.read().decode(charset, errors="replace")
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as exc:
            last_err = exc
            if attempt < 2:
                time.sleep(2.0 * (attempt + 1))
    raise RuntimeError(f"HTTP GET failed for {url}: {last_err}")


def clean_text(value: str | None) -> str:
    if not value:
        return ""
    text = html.unescape(str(value))
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text.rstrip(".") if text.endswith("..") else text


def normalize_doi(raw: str | None) -> str:
    if not raw:
        return ""
    doi = str(raw).strip()
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi, flags=re.I)
    doi = re.sub(r"^doi:\s*", "", doi, flags=re.I)
    return doi.strip().lower()


def normalize_arxiv_id(raw: str | None, *, require_arxiv_context: bool = False) -> str:
    if not raw:
        return ""
    val = str(raw).strip()
    if require_arxiv_context and "arxiv" not in val.lower():
        return ""
    m = re.search(r"(?:arxiv[:./\s]+|arxiv\.org/(?:abs|pdf)/)?(\d{4}\.\d{4,5})(?:v\d+)?", val, flags=re.I)
    if m:
        candidate = m.group(1)
        yy = int(candidate[:2])
        mm = int(candidate[2:4])
        if 7 <= yy <= 99 and 1 <= mm <= 12:
            return candidate
    return ""


def normalize_title_key(title: str) -> str:
    t = clean_text(title).lower()
    # Strip leading conference abstract poster codes (e.g. "P04.14.A ", "OS06.3.A ", "NSRG-26. ", "PP53. ")
    t = re.sub(r"^(?:[a-z]{1,6}\d+(?:\.\d+)*[a-z]?|[a-z]{2,6}-\d+)[\s.:-]+", "", t)
    # Harmonize common UK/US biomedical & numeric spelling variants so preprints merge with final articles
    replacements = (
        ("tumours", "tumors"),
        ("tumour", "tumor"),
        ("haemorrhage", "hemorrhage"),
        ("haematoma", "hematoma"),
        ("paediatric", "pediatric"),
        ("centres", "centers"),
        ("centre", "center"),
        ("characterisation", "characterization"),
        ("randomised", "randomized"),
        ("ten-year", "10-year"),
        ("ten year", "10 year"),
        ("five-year", "5-year"),
        ("comissural", "commissural"),
    )
    for src, dst in replacements:
        t = t.replace(src, dst)
    t = re.sub(r"[^a-z0-9]+", "", t)
    return t


def is_excluded_item(title: str, doi: str, raw_type: str = "") -> bool:
    tl = clean_text(title).lower()
    if not tl:
        return True
    if raw_type in EXCLUDED_OPENALEX_TYPES:
        return True
    for prefix in EXCLUDED_DOI_PREFIXES:
        if doi.startswith(prefix):
            return True
    for bad in EXCLUDED_TITLE_SUBSTRINGS:
        if bad in tl:
            return True
    if "supplementary file for" in tl:
        return True
    return False


def classify_category(raw_type: str, venue: str, doi: str, arxiv_id: str, title: str) -> str:
    rt = (raw_type or "").lower().strip()
    vl = (venue or "").lower()
    tl = (title or "").lower()

    if doi.startswith(BOOK_SERIES_DOI_PREFIX) or rt in {"book-chapter", "book", "edited-book", "reference-entry"}:
        return "book-chapter"
    if rt in {"conference-abstract", "conference-paper", "meeting-abstract"}:
        return "abstract-letter"
    # Detect Neuro-Oncology supplement conference abstracts by DOI pattern or ALL-CAPS abstract code
    if re.search(r"10\.1093/neuonc/no[a-z]{2}\d+\.\d+", doi):
        return "abstract-letter"
    if re.match(r"^(?:p\d+\.\d+|os\d+\.\d+|nsrg-\d+|pp\d+|ep\d+)", tl):
        return "abstract-letter"
    if rt in {"letter", "editorial", "commentary"} or tl.startswith("letter to") or tl.startswith("in reply:"):
        return "abstract-letter"
    if rt in {"preprint", "posted-content"} or (arxiv_id and (not doi or doi.startswith("10.48550/arxiv."))):
        return "preprint"
    if doi.startswith("10.13140/rg.") or doi.startswith("10.21203/rs."):
        return "preprint"
    if "arxiv" in vl and (not doi or doi.startswith("10.48550/arxiv.")):
        return "preprint"
    return "journal"


def format_venue(venue: str, doi: str, category: str, arxiv_id: str) -> str:
    v = clean_text(venue)
    if doi.startswith(BOOK_SERIES_DOI_PREFIX):
        return "Neurosurgery: A Case-Based Approach (Springer)"
    if doi.startswith("10.13140/rg."):
        return v or "ResearchGate Preprint"
    if doi.startswith("10.21203/rs."):
        return v or "Research Square Preprint"
    if not v and arxiv_id:
        return "arXiv Preprint"
    if v.lower() == "arxiv" or v.lower().startswith("arxiv:"):
        return "arXiv Preprint"
    if v.isupper() and len(v) > 5:
        return v.title()
    return v or ("Preprint" if category == "preprint" else "Peer-Reviewed Publication")


def fix_title_casing(title: str) -> str:
    t = clean_text(title)
    # Fix ligature glitches sometimes returned from Crossref/OpenAlex PDF extraction
    t = t.replace("\ufb01", "fi").replace("\ufb02", "fl")
    letters = [c for c in t if c.isalpha()]
    if letters and sum(1 for c in letters if c.isupper()) / len(letters) > 0.82 and len(letters) > 18:
        # Preserve common acronyms while converting ALL-CAPS abstract titles to sentence case
        acronyms = {
            "GBM", "AI", "MRI", "IDH", "MGMT", "PROMs", "PROMS", "PREMs", "PREMS",
            "TMS", "EEG", "SLF", "WHO", "CNS", "CNS5", "RANO", "EVD", "TBI", "ICH",
            "ALERT-GBM", "PRECISE-GBM", "DECIPHER-GBM", "SYNAPSE-GBM", "5-ALA", "UK",
        }
        words = t.split()
        out = []
        for idx, w in enumerate(words):
            stripped = re.sub(r"[^A-Za-z0-9-]", "", w)
            if stripped.upper() in acronyms or re.match(r"^(?:P\d+\.\d+|OS\d+\.\d+|NSRG-\d+|PP\d+)", stripped, re.I):
                out.append(w)
            elif idx == 0:
                out.append(w[0].upper() + w[1:].lower() if len(w) > 1 else w.upper())
            else:
                out.append(w.lower())
        return " ".join(out)
    return t


def fetch_openalex() -> tuple[dict[str, Any], list[dict[str, Any]]]:
    api_key = os.environ.get("OPENALEX_API_KEY", "").strip()
    key_suffix = f"&api_key={urllib.parse.quote(api_key)}" if api_key else ""
    author_url = f"https://api.openalex.org/authors/{AUTHOR_CONFIG['openalexId']}" + (
        f"?api_key={urllib.parse.quote(api_key)}" if api_key else ""
    )
    author_data = json.loads(http_get_text(author_url))

    works: list[dict[str, Any]] = []
    page = 1
    while True:
        url = (
            f"https://api.openalex.org/works?"
            f"filter=author.id:{AUTHOR_CONFIG['openalexId']}&per-page=200&page={page}"
            f"&sort=publication_year:desc{key_suffix}"
        )
        payload = json.loads(http_get_text(url))
        batch = payload.get("results", [])
        works.extend(batch)
        meta = payload.get("meta", {})
        if not batch or len(works) >= meta.get("count", 0) or page >= 5:
            break
        page += 1

    return author_data, works


def fetch_arxiv() -> list[dict[str, Any]]:
    # Polite pause per arXiv Terms of Use
    time.sleep(1.0)
    url = (
        "https://export.arxiv.org/api/query?"
        "search_query=au:%22Prajwal+Ghimire%22&sortBy=submittedDate&sortOrder=descending&max_results=50"
    )
    xml_text = http_get_text(url, accept="application/atom+xml")
    root = ET.fromstring(xml_text)
    ns = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}

    items: list[dict[str, Any]] = []
    for entry in root.findall("a:entry", ns):
        raw_id = entry.findtext("a:id", "", ns)
        arxiv_id = normalize_arxiv_id(raw_id)
        if not arxiv_id:
            continue
        title = clean_text(entry.findtext("a:title", "", ns))
        summary = clean_text(entry.findtext("a:summary", "", ns))
        published = (entry.findtext("a:published", "", ns) or "")[:10]
        authors = [clean_text(a.findtext("a:name", "", ns)) for a in entry.findall("a:author", ns)]
        cats = [c.attrib.get("term", "") for c in entry.findall("a:category", ns)]
        doi = normalize_doi(entry.findtext("arxiv:doi", "", ns))
        jref = clean_text(entry.findtext("arxiv:journal_ref", "", ns))

        haystack = " ".join([title, summary, jref, " ".join(authors), " ".join(cats)]).lower()
        if not any(marker in haystack for marker in ARXIV_DOMAIN_MARKERS):
            continue

        year = int(published[:4]) if published[:4].isdigit() else 0
        items.append(
            {
                "arxivId": arxiv_id,
                "arxivUrl": f"https://arxiv.org/abs/{arxiv_id}",
                "pdfUrl": f"https://arxiv.org/pdf/{arxiv_id}.pdf",
                "title": title,
                "year": year,
                "date": published,
                "authors": authors,
                "doi": doi,
                "journalRef": jref,
                "categories": cats[:3],
            }
        )
    return items


def fetch_europe_pmc() -> list[dict[str, Any]]:
    url = (
        "https://www.ebi.ac.uk/europepmc/webservices/rest/search?"
        f"query=AUTHORID:%22{AUTHOR_CONFIG['orcid']}%22&resultType=core&pageSize=100&format=json"
    )
    payload = json.loads(http_get_text(url))
    return payload.get("resultList", {}).get("result", [])


def fetch_orcid_works() -> list[dict[str, Any]]:
    url = f"https://pub.orcid.org/v3.0/{AUTHOR_CONFIG['orcid']}/works"
    payload = json.loads(http_get_text(url, accept="application/json"))
    return payload.get("group", [])


def make_scholar_url(title: str) -> str:
    q = f'"{title}" "Ghimire"'
    return f"https://scholar.google.com/scholar?q={urllib.parse.quote(q)}"


def make_researchgate_url(title: str, doi: str) -> str:
    if doi.startswith("10.13140/rg."):
        return f"https://doi.org/{doi}"
    return f"https://www.researchgate.net/search/publication?q={urllib.parse.quote(title)}"


def next_month_first_iso(now_utc: dt.datetime) -> str:
    year = now_utc.year + (1 if now_utc.month == 12 else 0)
    month = 1 if now_utc.month == 12 else now_utc.month + 1
    return dt.datetime(year, month, 1, 4, 0, tzinfo=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def compute_h_and_i10(citations: list[int]) -> tuple[int, int]:
    ordered = sorted((max(0, int(c)) for c in citations), reverse=True)
    h_idx = 0
    for rank, cites in enumerate(ordered, start=1):
        if cites >= rank:
            h_idx = rank
        else:
            break
    i10 = sum(1 for c in ordered if c >= 10)
    return h_idx, i10


def merge_publications(
    oa_works: list[dict[str, Any]],
    arxiv_works: list[dict[str, Any]],
    epmc_works: list[dict[str, Any]],
    orcid_groups: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    by_doi: dict[str, dict[str, Any]] = {}
    by_arxiv: dict[str, dict[str, Any]] = {}
    by_pmid: dict[str, dict[str, Any]] = {}
    by_title: dict[str, dict[str, Any]] = {}

    def find_existing(doi: str, arxiv_id: str, pmid: str, tkey: str) -> dict[str, Any] | None:
        if doi and doi in by_doi:
            return by_doi[doi]
        if arxiv_id and arxiv_id in by_arxiv:
            return by_arxiv[arxiv_id]
        if pmid and pmid in by_pmid:
            return by_pmid[pmid]
        if tkey and tkey in by_title:
            return by_title[tkey]
        return None

    def register(rec: dict[str, Any]) -> None:
        if rec["doi"]:
            by_doi[rec["doi"]] = rec
        if rec["arxivId"]:
            by_arxiv[rec["arxivId"]] = rec
        if rec["pmid"]:
            by_pmid[rec["pmid"]] = rec
        if rec["_tkey"]:
            by_title[rec["_tkey"]] = rec

    def upsert(candidate: dict[str, Any]) -> None:
        doi = candidate.get("doi", "")
        arxiv_id = candidate.get("arxivId", "")
        pmid = candidate.get("pmid", "")
        title = fix_title_casing(candidate.get("title", ""))
        tkey = normalize_title_key(title)
        if not tkey:
            return

        existing = find_existing(doi, arxiv_id, pmid, tkey)
        if existing is None:
            rec = {
                "title": title,
                "year": int(candidate.get("year") or 0),
                "date": candidate.get("date", ""),
                "venue": candidate.get("venue", ""),
                "rawType": candidate.get("rawType", ""),
                "category": candidate.get("category", "journal"),
                "authors": candidate.get("authors", []),
                "citations": int(candidate.get("citations") or 0),
                "doi": doi,
                "pmid": pmid,
                "pmcid": candidate.get("pmcid", ""),
                "arxivId": arxiv_id,
                "isOpenAccess": bool(candidate.get("isOpenAccess", False)),
                "pdfUrl": candidate.get("pdfUrl", ""),
                "sources": sorted(set(candidate.get("sources", []))),
                "_tkey": tkey,
            }
            records.append(rec)
            register(rec)
            return

        # Merge richer metadata into existing record
        # Prefer peer-reviewed journal over preprint when merging an arXiv mirror with a journal article
        if existing["category"] == "preprint" and candidate.get("category") in {"journal", "abstract-letter"}:
            existing["category"] = candidate["category"]
            if candidate.get("venue"):
                existing["venue"] = candidate["venue"]
            if candidate.get("doi") and not candidate["doi"].startswith("10.48550/arxiv."):
                existing["doi"] = candidate["doi"]
        if (not existing["doi"] or existing["doi"].startswith("10.48550/arxiv.")) and doi and not doi.startswith("10.48550/arxiv."):
            existing["doi"] = doi
        if not existing["arxivId"] and arxiv_id:
            existing["arxivId"] = arxiv_id
        if not existing["pmid"] and pmid:
            existing["pmid"] = pmid
        if not existing["pmcid"] and candidate.get("pmcid"):
            existing["pmcid"] = candidate["pmcid"]
        if not existing["venue"] and candidate.get("venue"):
            existing["venue"] = candidate["venue"]
        if len(candidate.get("authors", [])) > len(existing["authors"]):
            existing["authors"] = candidate["authors"]
        if int(candidate.get("citations") or 0) > existing["citations"]:
            existing["citations"] = int(candidate["citations"])
        if int(candidate.get("year") or 0) > existing["year"] and existing["year"] == 0:
            existing["year"] = int(candidate["year"])
        if candidate.get("date") and (not existing["date"] or len(candidate["date"]) > len(existing["date"])):
            existing["date"] = candidate["date"]
        if candidate.get("isOpenAccess"):
            existing["isOpenAccess"] = True
        if not existing["pdfUrl"] and candidate.get("pdfUrl"):
            existing["pdfUrl"] = candidate["pdfUrl"]
        existing["sources"] = sorted(set(existing["sources"]) | set(candidate.get("sources", [])))
        register(existing)

    # 1. OpenAlex (primary backbone: citations, OA PDFs, ResearchGate DOIs, co-authors)
    for w in oa_works:
        title = clean_text(w.get("display_name") or w.get("title") or "")
        doi = normalize_doi(w.get("doi"))
        raw_type = (w.get("type") or "").lower()
        if is_excluded_item(title, doi, raw_type):
            continue

        ids = w.get("ids") or {}
        pmid = ""
        if ids.get("pmid"):
            m = re.search(r"(\d+)", str(ids["pmid"]))
            if m:
                pmid = m.group(1)
        pmcid = ""
        if ids.get("pmcid"):
            m = re.search(r"(PMC\d+)", str(ids["pmcid"]), re.I)
            if m:
                pmcid = m.group(1).upper()

        arxiv_id = normalize_arxiv_id(doi, require_arxiv_context=True)
        for loc in w.get("locations") or []:
            lp = loc.get("landing_page_url") or ""
            if "arxiv.org" in lp and not arxiv_id:
                arxiv_id = normalize_arxiv_id(lp, require_arxiv_context=True)

        primary_loc = w.get("primary_location") or {}
        venue_raw = ((primary_loc.get("source") or {}).get("display_name")) or ""
        category = classify_category(raw_type, venue_raw, doi, arxiv_id, title)
        venue = format_venue(venue_raw, doi, category, arxiv_id)

        oa_info = w.get("open_access") or {}
        pdf_url = (primary_loc.get("pdf_url") or "") or (oa_info.get("oa_url") or "")
        if pdf_url and not pdf_url.startswith("http"):
            pdf_url = ""

        authors = [
            clean_text((a.get("author") or {}).get("display_name", ""))
            for a in (w.get("authorships") or [])
            if (a.get("author") or {}).get("display_name")
        ]

        sources = ["OpenAlex"]
        if doi.startswith("10.13140/rg."):
            sources.append("ResearchGate")
        if arxiv_id:
            sources.append("arXiv")
        if pmid:
            sources.append("PubMed")

        upsert(
            {
                "title": title,
                "year": w.get("publication_year") or 0,
                "date": w.get("publication_date") or "",
                "venue": venue,
                "rawType": raw_type,
                "category": category,
                "authors": authors,
                "citations": w.get("cited_by_count") or 0,
                "doi": doi,
                "pmid": pmid,
                "pmcid": pmcid,
                "arxivId": arxiv_id,
                "isOpenAccess": bool(oa_info.get("is_oa", False)),
                "pdfUrl": pdf_url,
                "sources": sources,
            }
        )

    # 2. Europe PMC (PMIDs, PMCIDs, ahead-of-print biomedical articles)
    for r in epmc_works:
        title = clean_text(r.get("title") or "")
        doi = normalize_doi(r.get("doi"))
        if is_excluded_item(title, doi, ""):
            continue

        pmid = str(r.get("pmid") or "").strip()
        pmcid = str(r.get("pmcid") or "").strip().upper()
        year = int(r.get("pubYear")) if str(r.get("pubYear", "")).isdigit() else 0
        venue_raw = clean_text((r.get("journalInfo") or {}).get("journal", {}).get("title") or r.get("journalTitle") or "")
        pub_types = [pt.lower() for pt in ((r.get("pubTypeList") or {}).get("pubType") or [])]
        raw_type = "letter" if "letter" in pub_types else ("review" if "review" in pub_types else "article")
        category = classify_category(raw_type, venue_raw, doi, "", title)
        venue = format_venue(venue_raw, doi, category, "")

        author_list = ((r.get("authorList") or {}).get("author") or [])
        authors = [
            clean_text(a.get("fullName") or f"{a.get('firstName', '')} {a.get('lastName', '')}")
            for a in author_list
            if a.get("fullName") or a.get("lastName")
        ]

        upsert(
            {
                "title": title,
                "year": year,
                "date": r.get("firstPublicationDate") or "",
                "venue": venue,
                "rawType": raw_type,
                "category": category,
                "authors": authors,
                "citations": int(r.get("citedByCount") or 0),
                "doi": doi,
                "pmid": pmid,
                "pmcid": pmcid,
                "arxivId": "",
                "isOpenAccess": r.get("isOpenAccess") == "Y",
                "pdfUrl": f"https://europepmc.org/articles/{pmcid}?pdf=render" if pmcid else "",
                "sources": ["Europe PMC", "PubMed"] if pmid else ["Europe PMC"],
            }
        )

    # 3. arXiv Atom API (attaches arXiv IDs to journal articles & adds standalone preprints)
    for ax in arxiv_works:
        title = ax["title"]
        doi = ax["doi"]
        arxiv_id = ax["arxivId"]
        if is_excluded_item(title, doi, "preprint"):
            continue
        category = "journal" if (doi and not doi.startswith("10.48550/arxiv.")) else "preprint"
        venue = ax["journalRef"] if ax["journalRef"] else "arXiv Preprint"
        upsert(
            {
                "title": title,
                "year": ax["year"],
                "date": ax["date"],
                "venue": venue,
                "rawType": "preprint",
                "category": category,
                "authors": ax["authors"],
                "citations": 0,
                "doi": doi,
                "pmid": "",
                "pmcid": "",
                "arxivId": arxiv_id,
                "isOpenAccess": True,
                "pdfUrl": ax["pdfUrl"],
                "sources": ["arXiv"],
            }
        )

    # 4. ORCID Works (catches regional/historical works not yet indexed in OpenAlex)
    for grp in orcid_groups:
        summaries = grp.get("work-summary") or []
        if not summaries:
            continue
        s = summaries[0]
        title = clean_text(((s.get("title") or {}).get("title") or {}).get("value"))
        raw_type = (s.get("type") or "").lower()
        ext_ids: dict[str, str] = {}
        for eid in (grp.get("external-ids") or {}).get("external-id") or []:
            etype = (eid.get("external-id-type") or "").lower()
            eval_ = eid.get("external-id-value") or ""
            if etype and eval_:
                ext_ids[etype] = eval_

        doi = normalize_doi(ext_ids.get("doi"))
        pmid = re.sub(r"\D+", "", ext_ids.get("pmid", ""))
        pmcid = ext_ids.get("pmc", "").upper()
        arxiv_id = normalize_arxiv_id(ext_ids.get("arxiv"))
        if is_excluded_item(title, doi, raw_type):
            continue

        pdate = s.get("publication-date") or {}
        yr_str = ((pdate.get("year") or {}).get("value")) or ""
        mo_str = ((pdate.get("month") or {}).get("value")) or ""
        dy_str = ((pdate.get("day") or {}).get("value")) or ""
        year = int(yr_str) if yr_str.isdigit() else 0
        date_str = "-".join(p for p in [yr_str, mo_str.zfill(2) if mo_str else "", dy_str.zfill(2) if dy_str else ""] if p)

        venue_raw = clean_text((s.get("journal-title") or {}).get("value"))
        category = classify_category(raw_type, venue_raw, doi, arxiv_id, title)
        venue = format_venue(venue_raw, doi, category, arxiv_id)

        sources = ["ORCID"]
        if arxiv_id:
            sources.append("arXiv")
        if pmid:
            sources.append("PubMed")

        upsert(
            {
                "title": title,
                "year": year,
                "date": date_str,
                "venue": venue,
                "rawType": raw_type,
                "category": category,
                "authors": ["Prajwal Ghimire"],
                "citations": 0,
                "doi": doi,
                "pmid": pmid,
                "pmcid": pmcid,
                "arxivId": arxiv_id,
                "isOpenAccess": bool(pmcid or arxiv_id),
                "pdfUrl": f"https://arxiv.org/pdf/{arxiv_id}.pdf" if arxiv_id else "",
                "sources": sources,
            }
        )

    # Finalize, sort newest-first (then citations desc, then title), and build clean public records
    finalized: list[dict[str, Any]] = []
    for idx, rec in enumerate(
        sorted(
            records,
            key=lambda r: (r["year"], r["date"] or f"{r['year']}-00-00", r["citations"], r["title"].lower()),
            reverse=True,
        ),
        start=1,
    ):
        doi = rec["doi"]
        arxiv_id = rec["arxivId"]
        pmid = rec["pmid"]
        pmcid = rec["pmcid"]
        is_rg_doi = doi.startswith("10.13140/rg.")

        # Format compact author string without combining mid-list ellipsis and trailing "et al."
        authors = rec["authors"] or ["Prajwal Ghimire"]
        if len(authors) > 7:
            g_idx = next((i for i, a in enumerate(authors) if "ghimire" in a.lower()), -1)
            if g_idx == len(authors) - 1:
                author_display = ", ".join(authors[:4]) + ", …, " + authors[g_idx]
            elif g_idx >= 5:
                author_display = ", ".join(authors[:4]) + ", …, " + authors[g_idx] + ", …, " + authors[-1]
            else:
                author_display = ", ".join(authors[:6]) + ", et al."
        else:
            author_display = ", ".join(authors)

        primary_url = (
            f"https://doi.org/{doi}"
            if doi
            else (
                f"https://arxiv.org/abs/{arxiv_id}"
                if arxiv_id
                else (
                    f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"
                    if pmid
                    else make_scholar_url(rec["title"])
                )
            )
        )

        finalized.append(
            {
                "id": f"pub-{idx:03d}",
                "title": rec["title"],
                "year": rec["year"],
                "date": rec["date"] or (str(rec["year"]) if rec["year"] else ""),
                "venue": rec["venue"],
                "category": rec["category"],
                "authors": author_display,
                "authorList": authors,
                "authorCount": len(authors),
                "citations": rec["citations"],
                "doi": doi,
                "pmid": pmid,
                "pmcid": pmcid,
                "arxivId": arxiv_id,
                "isOpenAccess": rec["isOpenAccess"],
                "isResearchGateDoi": is_rg_doi,
                "sources": rec["sources"],
                "links": {
                    "primary": primary_url,
                    "doi": f"https://doi.org/{doi}" if doi and not is_rg_doi else "",
                    "pubmed": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid else "",
                    "arxiv": f"https://arxiv.org/abs/{arxiv_id}" if arxiv_id else "",
                    "pdf": rec["pdfUrl"] or (f"https://arxiv.org/pdf/{arxiv_id}.pdf" if arxiv_id else ""),
                    "googleScholar": make_scholar_url(rec["title"]),
                    "researchGate": make_researchgate_url(rec["title"], doi),
                },
            }
        )

    return finalized


def main() -> int:
    now_utc = dt.datetime.now(dt.timezone.utc)
    source_status: dict[str, dict[str, Any]] = {}

    oa_author: dict[str, Any] = {}
    oa_works: list[dict[str, Any]] = []
    try:
        oa_author, oa_works = fetch_openalex()
        source_status["OpenAlex"] = {"ok": True, "fetched": len(oa_works)}
        print(f"  [OK] OpenAlex: {len(oa_works)} works (author cited_by_count={oa_author.get('cited_by_count')})")
    except Exception as exc:
        source_status["OpenAlex"] = {"ok": False, "error": str(exc)}
        print(f"  [WARN] OpenAlex fetch failed: {exc}", file=sys.stderr)

    epmc_works: list[dict[str, Any]] = []
    try:
        epmc_works = fetch_europe_pmc()
        source_status["Europe PMC"] = {"ok": True, "fetched": len(epmc_works)}
        print(f"  [OK] Europe PMC: {len(epmc_works)} works")
    except Exception as exc:
        source_status["Europe PMC"] = {"ok": False, "error": str(exc)}
        print(f"  [WARN] Europe PMC fetch failed: {exc}", file=sys.stderr)

    arxiv_works: list[dict[str, Any]] = []
    try:
        arxiv_works = fetch_arxiv()
        source_status["arXiv"] = {"ok": True, "fetched": len(arxiv_works)}
        print(f"  [OK] arXiv: {len(arxiv_works)} disambiguated works")
    except Exception as exc:
        source_status["arXiv"] = {"ok": False, "error": str(exc)}
        print(f"  [WARN] arXiv fetch failed: {exc}", file=sys.stderr)

    orcid_groups: list[dict[str, Any]] = []
    try:
        orcid_groups = fetch_orcid_works()
        source_status["ORCID"] = {"ok": True, "fetched": len(orcid_groups)}
        print(f"  [OK] ORCID: {len(orcid_groups)} work groups")
    except Exception as exc:
        source_status["ORCID"] = {"ok": False, "error": str(exc)}
        print(f"  [WARN] ORCID fetch failed: {exc}", file=sys.stderr)

    publications = merge_publications(oa_works, arxiv_works, epmc_works, orcid_groups)

    # Safety guard: prevent accidental wipeout if all upstream APIs are temporarily unreachable
    prev_count = 0
    if DATA_JSON_PATH.is_file():
        try:
            prev_data = json.loads(DATA_JSON_PATH.read_text(encoding="utf-8"))
            prev_count = len(prev_data.get("publications", []))
        except Exception:
            prev_count = 0

    if len(publications) == 0 or (prev_count >= 20 and len(publications) < prev_count * 0.5):
        print(
            f"  [ABORT] Refusing to overwrite {prev_count} existing publications with {len(publications)} fetched records.",
            file=sys.stderr,
        )
        return 1

    # Compute summary metrics
    cat_counts = {
        "all": len(publications),
        "journal": sum(1 for p in publications if p["category"] == "journal"),
        "preprint": sum(1 for p in publications if p["category"] == "preprint"),
        "arxiv": sum(1 for p in publications if p["arxivId"]),
        "book-chapter": sum(1 for p in publications if p["category"] == "book-chapter"),
        "abstract-letter": sum(1 for p in publications if p["category"] == "abstract-letter"),
    }

    calc_h, calc_i10 = compute_h_and_i10([p["citations"] for p in publications])
    oa_stats = oa_author.get("summary_stats") or {}
    total_citations = max(
        int(oa_author.get("cited_by_count") or 0),
        sum(p["citations"] for p in publications),
    )
    h_index = max(int(oa_stats.get("h_index") or 0), calc_h)
    i10_index = max(int(oa_stats.get("i10_index") or 0), calc_i10)

    years = sorted({p["year"] for p in publications if p["year"] > 0}, reverse=True)

    output_obj = {
        "metadata": {
            "author": AUTHOR_CONFIG["name"],
            "orcid": AUTHOR_CONFIG["orcid"],
            "openalexId": AUTHOR_CONFIG["openalexId"],
            "scopusId": AUTHOR_CONFIG["scopusId"],
            "googleScholarId": AUTHOR_CONFIG["googleScholarId"],
            "lastUpdated": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "lastUpdatedDisplay": now_utc.strftime("%d %b %Y"),
            "nextScheduledRefresh": next_month_first_iso(now_utc),
            "refreshSchedule": "Monthly (1st of every month at 04:00 UTC via GitHub Actions)",
            "sourceStatus": source_status,
        },
        "profiles": AUTHOR_CONFIG["profiles"],
        "metrics": {
            "totalWorks": len(publications),
            "journalArticles": cat_counts["journal"],
            "arxivWorks": cat_counts["arxiv"],
            "bookChapters": cat_counts["book-chapter"],
            "abstractsAndLetters": cat_counts["abstract-letter"],
            "openAccessCount": sum(1 for p in publications if p["isOpenAccess"]),
            "totalCitations": total_citations,
            "hIndex": h_index,
            "i10Index": i10_index,
            "yearSpan": f"{min(years)}–{max(years)}" if years else "",
        },
        "counts": cat_counts,
        "years": years,
        "publications": publications,
    }

    DATA_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATA_JSON_PATH.write_text(json.dumps(output_obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    js_header = (
        "/**\n"
        " * Auto-generated Research Publications Dataset for prazg.github.io\n"
        " * Refreshed automatically on the 1st of every month via .github/workflows/refresh-publications.yml\n"
        " * Sources: OpenAlex (A5038763964), arXiv API, Europe PMC & ORCID (0000-0003-2884-956X),\n"
        " *          cross-referenced with Google Scholar & ResearchGate links.\n"
        " *\n"
        " * Do not hand-edit; run `python scripts/refresh_publications.py` to regenerate.\n"
        " */\n\n"
    )
    JS_MODULE_PATH.write_text(
        js_header + "export const PUBLICATIONS_DATA = " + json.dumps(output_obj, indent=2, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )

    print(
        f"  [DONE] Wrote {len(publications)} deduplicated publications "
        f"(Journal: {cat_counts['journal']}, arXiv: {cat_counts['arxiv']}, "
        f"Book Chapters: {cat_counts['book-chapter']}, Abstracts/Letters: {cat_counts['abstract-letter']}; "
        f"Citations: {total_citations}, h-index: {h_index}, i10-index: {i10_index})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
