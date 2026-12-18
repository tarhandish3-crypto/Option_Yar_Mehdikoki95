/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  ListTree,
  Moon,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';

type DocId = 'features' | 'prompt';
type ViewMode = 'formatted' | 'raw';

interface DocConfig {
  id: DocId;
  title: string;
  subtitle: string;
  filename: string;
  url: string;
}

interface ParsedSection {
  id: string;
  title: string;
  startLine: number;
  body: string;
}

const DOCS: Record<DocId, DocConfig> = {
  features: {
    id: 'features',
    title: 'خلاصه قابلیت‌ها',
    subtitle: 'مرور سریع امکانات تا نسخهٔ ۱۵٫۷٫۳',
    filename: 'features_V15.7.3.md',
    url: '/assets/aistudio/features_V15.7.3.md',
  },
  prompt: {
    id: 'prompt',
    title: 'پرامپت کامل ساخت',
    subtitle: 'مشخصات کامل فنی و بخش‌های ۰ تا ۴۱',
    filename: 'prompt-strategy-pnl_V15.7.3.md',
    url: '/assets/aistudio/prompt-strategy-pnl_V15.7.3.md',
  },
};

function parseMarkdownSections(content: string): {
  headerTitle: string;
  preamble: string;
  sections: ParsedSection[];
} {
  if (!content) {
    return { headerTitle: '', preamble: '', sections: [] };
  }
  const lines = content.split(/\r?\n/);
  let headerTitle = '';
  const preambleLines: string[] = [];
  const sections: ParsedSection[] = [];
  let currentSection: { title: string; startLine: number; lines: string[] } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.startsWith('# ')) {
      headerTitle = line.slice(2).trim();
      continue;
    }
    if (line.startsWith('## ')) {
      if (currentSection) {
        sections.push({
          id: `sec-${sections.length}`,
          title: currentSection.title,
          startLine: currentSection.startLine,
          body: currentSection.lines.join('\n').trim(),
        });
      }
      currentSection = {
        title: line.slice(3).trim(),
        startLine: i + 1,
        lines: [],
      };
    } else if (currentSection) {
      currentSection.lines.push(line);
    } else {
      preambleLines.push(line);
    }
  }

  if (currentSection) {
    sections.push({
      id: `sec-${sections.length}`,
      title: currentSection.title,
      startLine: currentSection.startLine,
      body: currentSection.lines.join('\n').trim(),
    });
  }

  return {
    headerTitle,
    preamble: preambleLines.join('\n').trim(),
    sections,
  };
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          dir="ltr"
          className="mx-0.5 inline-block rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[0.82em] text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900 dark:text-white">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function MarkdownSectionBody({ body }: { body: string }) {
  const lines = useMemo(() => body.split(/\r?\n/), [body]);

  return (
    <div className="space-y-2 text-[14.5px] leading-7 text-slate-700 dark:text-slate-300">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (trimmed === '---') {
          return <hr key={idx} className="my-3 border-slate-200 dark:border-slate-800" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h4
              key={idx}
              className="mt-4 mb-1.5 text-[15px] font-bold text-slate-900 dark:text-slate-100"
            >
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        }
        const indentMatch = line.match(/^(\s*)[-*]\s+(.*)$/);
        if (indentMatch) {
          const spaces = indentMatch[1].length;
          const depth = Math.min(3, Math.floor(spaces / 2));
          const paddingRight = depth * 18;
          return (
            <div
              key={idx}
              style={{ paddingRight: `${paddingRight}px` }}
              className="flex items-start gap-2.5"
            >
              <span
                className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  depth === 0
                    ? 'bg-blue-600 dark:bg-blue-400'
                    : 'bg-slate-400 dark:bg-slate-500'
                }`}
              />
              <div className="min-w-0 flex-1">{renderInlineMarkdown(indentMatch[2])}</div>
            </div>
          );
        }
        const numMatch = line.match(/^(\s*)([۰-۹0-9]+[.)])\s+(.*)$/);
        if (numMatch) {
          const spaces = numMatch[1].length;
          const depth = Math.min(3, Math.floor(spaces / 2));
          return (
            <div
              key={idx}
              style={{ paddingRight: `${depth * 18}px` }}
              className="flex items-start gap-2"
            >
              <span className="min-w-5 shrink-0 font-semibold text-blue-700 dark:text-blue-400">
                {numMatch[2]}
              </span>
              <div className="min-w-0 flex-1">{renderInlineMarkdown(numMatch[3])}</div>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-7">
            {renderInlineMarkdown(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export default function App() {
  const [activeDoc, setActiveDoc] = useState<DocId>('features');
  const [viewMode, setViewMode] = useState<ViewMode>('formatted');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [contents, setContents] = useState<Partial<Record<DocId, string>>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    let cancelled = false;
    async function loadAllDocs() {
      setLoading(true);
      setError('');
      try {
        const [fRes, pRes] = await Promise.all([
          fetch(DOCS.features.url),
          fetch(DOCS.prompt.url),
        ]);
        if (!fRes.ok || !pRes.ok) {
          throw new Error('خطا در بارگذاری فایل‌های مستندات');
        }
        const [fText, pText] = await Promise.all([fRes.text(), pRes.text()]);
        if (!cancelled) {
          setContents({ features: fText, prompt: pText });
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'خطای نامشخص در دریافت فایل‌ها');
          setLoading(false);
        }
      }
    }
    loadAllDocs();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentContent = contents[activeDoc] ?? '';
  const parsed = useMemo(() => parseMarkdownSections(currentContent), [currentContent]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return parsed.sections;
    return parsed.sections.filter(
      (sec) => sec.title.toLowerCase().includes(q) || sec.body.toLowerCase().includes(q),
    );
  }, [parsed.sections, searchQuery]);

  const stats = useMemo(() => {
    if (!currentContent) return { lines: 0, kb: '0' };
    const lines = currentContent.split(/\r?\n/).length;
    const kb = (new Blob([currentContent]).size / 1024).toFixed(1);
    return { lines, kb };
  }, [currentContent]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? '' : prev));
      }, 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownload = (docId: DocId) => {
    const text = contents[docId];
    if (!text) return;
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = DOCS[docId].filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const jumpToSection = (secId: string) => {
    setActiveSectionId(secId);
    if (viewMode !== 'formatted') {
      setViewMode('formatted');
      window.setTimeout(() => {
        sectionRefs.current[secId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    sectionRefs.current[secId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToLatestChanges = () => {
    const targetIdx = parsed.sections.findIndex(
      (s) => s.title.includes('۳۶.') || s.title.includes('۹. موقعیت'),
    );
    if (targetIdx >= 0) {
      jumpToSection(parsed.sections[targetIdx].id);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Right Zone: Brand & Version */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  پرامپت‌ها و مستندات اپشن‌یار
                </h1>
                <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                  نسخهٔ ۱۵٫۷٫۳ · افزونه ۰٫۸٫۱ · پایتون ۰٫۷٫۶
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                به‌روزرسانی کامل از ۱۵٫۲٫۲ تا ۱۵٫۷٫۳ (تغییرات بخش‌های ۳۱ تا ۴۱)
              </p>
            </div>
          </div>

          {/* Center Zone: Document Switcher */}
          <nav
            aria-label="انتخاب سند"
            className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
          >
            {(['features', 'prompt'] as DocId[]).map((id) => {
              const active = activeDoc === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveDoc(id);
                    setSearchQuery('');
                    setActiveSectionId('');
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {DOCS[id].title}
                </button>
              );
            })}
          </nav>

          {/* Left Zone: Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(currentContent, `full-${activeDoc}`)}
              disabled={!currentContent}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedId === `full-${activeDoc}` ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>کپی شد</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>کپی کل فایل</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleDownload(activeDoc)}
              disabled={!currentContent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>دانلود {DOCS[activeDoc].filename}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="تغییر تم"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pl-1">
          {/* Quick Download Box */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                فایل‌های نهایی نسخهٔ ۱۵٫۷٫۳
              </span>
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="space-y-2">
              {(['features', 'prompt'] as DocId[]).map((id) => (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {DOCS[id].filename}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {DOCS[id].title}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(contents[id] ?? '', `side-${id}`)}
                      disabled={!contents[id]}
                      title="کپی"
                      className="rounded p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {copiedId === `side-${id}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(id)}
                      disabled={!contents[id]}
                      title="دانلود"
                      className="rounded p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Search & TOC */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در بخش‌ها و متن..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <ListTree className="h-3.5 w-3.5" />
                فهرست بخش‌ها ({filteredSections.length})
              </span>
              {activeDoc === 'prompt' && (
                <button
                  type="button"
                  onClick={jumpToLatestChanges}
                  className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  پرش به ۱۵٫۵ تا ۱۵٫۷٫۳
                </button>
              )}
            </div>

            <div className="max-h-[420px] space-y-1 overflow-y-auto pl-1">
              {filteredSections.map((sec) => {
                const isNew =
                  activeDoc === 'prompt' &&
                  /^(۳۱|۳۲|۳۳|۳۴|۳۵|۳۶|۳۷|۳۸|۳۹|۴۰|۴۱)\./.test(sec.title);
                const isSelected = activeSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => jumpToSection(sec.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="line-clamp-2 leading-5">{sec.title}</span>
                    {isNew && (
                      <span className="mt-0.5 shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        جدید
                      </span>
                    )}
                  </button>
                );
              })}
              {!loading && filteredSections.length === 0 && (
                <div className="py-4 text-center text-xs text-slate-500">
                  موردی با این جستجو یافت نشد.
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Main Document Panel */}
        <main className="min-w-0 space-y-4">
          {/* Document Meta & View Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {parsed.headerTitle || DOCS[activeDoc].title}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span dir="ltr">{DOCS[activeDoc].filename}</span>
                <span>•</span>
                <span>{stats.lines.toLocaleString('fa-IR')} خط</span>
                <span>•</span>
                <span>{stats.kb} کیلوبایت</span>
              </div>
            </div>

            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setViewMode('formatted')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'formatted'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                نمایش خوانا
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'raw'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                متن خام Markdown
              </button>
            </div>
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              در حال بارگذاری مستندات نسخهٔ ۱۵٫۷٫۳...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          ) : viewMode === 'raw' ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <pre
                dir="rtl"
                className="max-h-[75vh] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-[13px] leading-6 text-slate-800 dark:bg-slate-950 dark:text-slate-200"
              >
                {currentContent}
              </pre>
            </div>
          ) : (
            <div className="space-y-4">
              {parsed.preamble && !searchQuery.trim() && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
                  <MarkdownSectionBody body={parsed.preamble} />
                </div>
              )}

              {filteredSections.map((sec) => {
                const isUpdatedBlock =
                  activeDoc === 'prompt' &&
                  /^(۳۱|۳۲|۳۳|۳۴|۳۵|۳۶|۳۷|۳۸|۳۹|۴۰|۴۱)\./.test(sec.title);
                return (
                  <section
                    key={sec.id}
                    ref={(el) => {
                      sectionRefs.current[sec.id] = el;
                    }}
                    className={`scroll-mt-24 rounded-xl border bg-white p-5 transition-colors dark:bg-slate-900 ${
                      isUpdatedBlock
                        ? 'border-emerald-200 dark:border-emerald-900/70'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {sec.title}
                        </h3>
                        {isUpdatedBlock && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            به‌روزرسانی ۱۵٫۲٫۳ تا ۱۵٫۷٫۳
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(`## ${sec.title}\n\n${sec.body}`, sec.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {copiedId === sec.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            کپی شد
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            کپی بخش
                          </>
                        )}
                      </button>
                    </div>
                    <MarkdownSectionBody body={sec.body} />
                  </section>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
