"use client";

import { diffLines } from "diff";
import { Check, Copy, Download, FileCode2 } from "lucide-react";
import { useMemo, useState } from "react";

interface CodeDiffViewProps {
  beforeHtml: string;
  afterHtml: string;
  filename?: string;
  title?: string;
}

interface DiffRow {
  prefix: " " | "+" | "-";
  text: string;
  kind: "added" | "removed" | "context";
  lineNo: number;
}

export function CodeDiffView({
  beforeHtml,
  afterHtml,
  filename = "fixed.html",
  title = "Unified HTML Diff",
}: CodeDiffViewProps) {
  const [copied, setCopied] = useState(false);
  const isCode = filename !== "fixed.html";

  const { rows, addedCount, removedCount } = useMemo(() => {
    const changes = diffLines(beforeHtml, afterHtml);
    const computed: DiffRow[] = [];
    let added = 0;
    let removed = 0;
    let nextLine = 1;

    for (const part of changes) {
      const splitLines = part.value.split("\n");
      if (splitLines[splitLines.length - 1] === "") {
        splitLines.pop();
      }
      for (const line of splitLines) {
        if (part.added) {
          added += 1;
          computed.push({ prefix: "+", text: line, kind: "added", lineNo: nextLine++ });
        } else if (part.removed) {
          removed += 1;
          computed.push({ prefix: "-", text: line, kind: "removed", lineNo: nextLine });
        } else {
          computed.push({ prefix: " ", text: line, kind: "context", lineNo: nextLine++ });
        }
      }
    }

    return { rows: computed, addedCount: added, removedCount: removed };
  }, [beforeHtml, afterHtml]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(afterHtml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const mime = filename.endsWith(".css") ? "text/css" : filename.endsWith(".html") ? "text/html" : "text/plain";
    const blob = new Blob([afterHtml], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <FileCode2 className="h-4 w-4 text-indigo-400" />
            <span>{title}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
              +{addedCount}
            </span>
            <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-300">
              -{removedCount}
            </span>
          </div>
          {addedCount === 0 && removedCount === 0 && (
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              No HTML modifications applied
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                {isCode ? "Copy Patched Code" : "Copy Patched HTML"}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" />
            Download {filename}
          </button>
        </div>
      </div>

      <div className="max-h-[560px] overflow-auto bg-slate-950 font-mono text-xs leading-6">
        <table className="w-full border-collapse">
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={`${idx}-${row.kind}`}
                className={
                  row.kind === "added"
                    ? "bg-emerald-500/12 text-emerald-200"
                    : row.kind === "removed"
                      ? "bg-rose-500/12 text-rose-200"
                      : "text-slate-400 hover:bg-slate-900/60"
                }
              >
                <td className="w-12 select-none border-r border-slate-800/80 px-2.5 text-right text-[11px] text-slate-600">
                  {row.lineNo}
                </td>
                <td
                  className={`w-7 select-none px-2 text-center font-semibold ${
                    row.kind === "added"
                      ? "text-emerald-400"
                      : row.kind === "removed"
                        ? "text-rose-400"
                        : "text-slate-600"
                  }`}
                >
                  {row.prefix}
                </td>
                <td className="whitespace-pre pr-4">{row.text || " "}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
