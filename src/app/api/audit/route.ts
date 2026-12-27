import * as cheerio from "cheerio";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { runClosedLoopAudit, runClosedLoopCodeAudit } from "../../../lib/agents/verifier";
import { SAMPLES } from "../../../lib/samples";
import type { CodeLanguage } from "../../../lib/types";

interface AuditRequestBody {
  mode: "sample" | "url" | "html" | "code";
  sampleId?: string;
  url?: string;
  html?: string;
  code?: string;
  language?: CodeLanguage;
  geminiApiKey?: string;
}

const ALLOWED_LANGUAGES: readonly CodeLanguage[] = ["tsx", "jsx", "css", "vue"] as const;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function errorResponse(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export const maxDuration = 300;

const blocked = new BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const) {
  blocked.addSubnet(ip, bits, "ipv4");
}
for (const [ip, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) {
  blocked.addSubnet(ip, bits, "ipv6");
}

function isBlockedIp(addr: string, family: number): boolean {
  const mappedV4 = addr.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedV4) return blocked.check(mappedV4[1], "ipv4");
  return blocked.check(addr, family === 6 ? "ipv6" : "ipv4");
}

async function safeFetch(start: URL): Promise<{ res: Response; finalUrl: string }> {
  let url = start;
  const signal = AbortSignal.timeout(10000);
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") break;
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
    if (addrs.some((a) => isBlockedIp(a.address, a.family))) break;
    const res = await fetch(url, {
      headers: { "User-Agent": BROWSER_USER_AGENT, Accept: "text/html" },
      redirect: "manual",
      signal,
    });
    const next = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !next) return { res, finalUrl: url.toString() };
    url = new URL(next, url);
  }
  throw new Error("Blocked URL");
}

export async function POST(req: Request): Promise<Response> {
  let body: AuditRequestBody;

  try {
    body = (await req.json()) as AuditRequestBody;
  } catch {
    return errorResponse("Invalid JSON request body.", 400);
  }

  if (!body || !["sample", "url", "html", "code"].includes(body.mode)) {
    return errorResponse('Invalid mode. Expected "sample", "url", "html", or "code".', 400);
  }

  let geminiApiKey: string | undefined;
  if (typeof body.geminiApiKey === "string") {
    const trimmed = body.geminiApiKey.trim();
    if (trimmed.length > 256) {
      return errorResponse("API key exceeds maximum allowed length (256 characters).", 400);
    }
    if (trimmed) geminiApiKey = trimmed;
  }

  let sourceHtml = "";
  let sourceLabel = "";
  let codeLanguage: CodeLanguage = "tsx";

  if (body.mode === "code") {
    const rawCode = body.code?.trim() ?? "";
    if (!rawCode) {
      return errorResponse("Please provide non-empty frontend code to audit.", 400);
    }
    if (Buffer.byteLength(rawCode, "utf8") > 300_000) {
      return errorResponse("Code exceeds 300 KB limit.", 413);
    }
    codeLanguage =
      body.language && ALLOWED_LANGUAGES.includes(body.language) ? body.language : "tsx";
    sourceHtml = rawCode;
    sourceLabel = `Frontend Code (.${codeLanguage})`;
  } else if (body.mode === "sample") {
    const sample = SAMPLES.find((s) => s.id === body.sampleId);
    if (!sample) {
      return errorResponse(
        `Sample "${body.sampleId ?? ""}" not found. Valid IDs: ${SAMPLES.map((s) => s.id).join(", ")}.`,
        400
      );
    }
    sourceHtml = sample.html;
    sourceLabel = sample.label;
  } else if (body.mode === "url") {
    const rawUrl = body.url?.trim() ?? "";
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return errorResponse("Please provide a valid URL starting with http:// or https://.", 400);
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return errorResponse("Only http:// and https:// URLs are supported.", 400);
    }

    try {
      const { res, finalUrl } = await safeFetch(parsedUrl);

      if (!res.ok) {
        return errorResponse(
          `Could not fetch "${parsedUrl.hostname}" (HTTP ${res.status}). The site may be blocking automated requests — try pasting its HTML directly.`,
          400
        );
      }

      const contentLen = Number(res.headers.get("content-length") ?? "0");
      if (contentLen > 300_000) {
        return errorResponse("Page is too large (limit 300 KB). Paste the relevant section instead.", 413);
      }
      sourceHtml = await res.text();
      if (!sourceHtml.trim()) {
        return errorResponse("The fetched page returned empty HTML.", 400);
      }
      if (Buffer.byteLength(sourceHtml, "utf8") > 300_000) {
        return errorResponse("Page is too large (limit 300 KB). Paste the relevant section instead.", 413);
      }
      const $ = cheerio.load(sourceHtml);
      const visible = $("body").clone();
      visible.find("script,style,noscript").remove();
      if (visible.text().trim().length < 80 && !visible.find("input,button,a,img").length && $("script").length) {
        return errorResponse("This page renders with JavaScript (SPA). Paste its rendered HTML instead.", 422);
      }
      if (!$("base[href]").length) {
        const baseTag = $("<base>").attr("href", finalUrl);
        if ($("head").length) $("head").prepend(baseTag);
        else $.root().prepend(baseTag);
        sourceHtml = $.html();
      }
      sourceLabel = parsedUrl.hostname + (parsedUrl.pathname !== "/" ? parsedUrl.pathname : "");
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      return errorResponse(
        isTimeout
          ? `Timed out fetching "${parsedUrl.hostname}" after 10 seconds. Try pasting the page HTML directly.`
          : `Failed to reach "${parsedUrl.hostname}". Check the URL or paste the page HTML directly.`,
        400
      );
    }
  } else {
    const rawHtml = body.html?.trim() ?? "";
    if (!rawHtml) {
      return errorResponse("Please provide a non-empty HTML string.", 400);
    }
    if (Buffer.byteLength(rawHtml, "utf8") > 300_000) {
      return errorResponse("HTML payload exceeds 300 KB limit.", 413);
    }
    if (!/<[a-z][\s\S]*>/i.test(rawHtml)) return errorResponse("This doesn't look like HTML.");
    sourceHtml = rawHtml;
    sourceLabel = "Pasted HTML";
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };
      try {
        const result =
          body.mode === "code"
            ? await runClosedLoopCodeAudit(
                sourceHtml,
                codeLanguage,
                sourceLabel,
                (step) => send({ type: "step", step }),
                geminiApiKey
              )
            : await runClosedLoopAudit(
                sourceHtml,
                sourceLabel,
                (step) => send({ type: "step", step }),
                geminiApiKey
              );
        send({ type: "result", data: result });
      } catch (err) {
        console.error("Audit route error:", err);
        send({ type: "error", error: "Audit pipeline failed unexpectedly. Please try again." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
