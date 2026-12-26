import { runClosedLoopAudit } from "../../../lib/agents/verifier";
import { SAMPLES } from "../../../lib/samples";

interface AuditRequestBody {
  mode: "sample" | "url" | "html";
  sampleId?: string;
  url?: string;
  html?: string;
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function errorResponse(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export async function POST(req: Request): Promise<Response> {
  let body: AuditRequestBody;

  try {
    body = (await req.json()) as AuditRequestBody;
  } catch {
    return errorResponse("Invalid JSON request body.", 400);
  }

  if (!body || !["sample", "url", "html"].includes(body.mode)) {
    return errorResponse('Invalid mode. Expected "sample", "url", or "html".', 400);
  }

  let sourceHtml = "";
  let sourceLabel = "";

  if (body.mode === "sample") {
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
      const res = await fetch(parsedUrl.toString(), {
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        return errorResponse(
          `Could not fetch "${parsedUrl.hostname}" (HTTP ${res.status}). The site may be blocking automated requests — try pasting its HTML directly.`,
          400
        );
      }

      sourceHtml = await res.text();
      if (!sourceHtml.trim()) {
        return errorResponse("The fetched page returned empty HTML.", 400);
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
    sourceHtml = rawHtml;
    sourceLabel = "Pasted HTML";
  }

  const result = await runClosedLoopAudit(sourceHtml, sourceLabel);
  return Response.json(result, { status: 200 });
}
