export async function fetchFileFromUrl(url: string): Promise<[ArrayBuffer, string | null]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch file from URL: ${response.status} ${response.statusText}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return [arrayBuffer, response.headers.get("content-type")];
}

export function assertValidImageMimeType(mimeType: string | null): string {
  //normalize mime type
  if (!mimeType) throw new Error("Invalid image mime type: null");
  const normalizedMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime === "image/png") return "image/png";
  if (normalizedMime === "image/jpeg") return "image/jpeg";
  if (normalizedMime === "image/jpg") return "image/jpg";
  //not valid image mime type
  throw new Error(`Invalid image mime type: ${mimeType}`);
}

export function getImageFileExtension(mimeType: string): string {
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/jpeg") return ".jpg";
  if (mimeType === "image/jpg") return ".jpg";
  throw new Error(`Invalid image mime type: ${mimeType}`);
}

export function assertPdfMimeType(mimeType: string | null): string {
  if (!mimeType) throw new Error("Invalid pdf mime type: null");
  const normalizedMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime === "application/pdf") return "application/pdf";
  throw new Error(`Invalid pdf mime type: ${mimeType}`);
}

// AI edition of the TSCreator datapack manual, hosted on Vercel and built from one Markdown file.
// Layout: /llms.txt (index), /schema/column-fields.json, /examples/*.txt, and /guide/<topic> served as
// text/markdown, so no HTML conversion is needed. /validate_datapack.py checks a file before upload.
const DEFAULT_MANUAL_BASE_URL = "https://tsc-datapack-manual.vercel.app";
const MANUAL_FETCH_TIMEOUT_MS = 15_000;
const MAX_MANUAL_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB

const SAFE_TOPIC_REGEX = /^[a-z0-9-]+$/;
const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/;

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " "
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#(\d{1,7})|#x([0-9a-fA-F]{1,6}));/gi, (full, dec, hex) => {
    const named = HTML_ENTITIES[full.toLowerCase()];
    if (named !== undefined) return named;
    const codePoint = dec ? Number.parseInt(dec, 10) : hex ? Number.parseInt(hex, 16) : NaN;
    if (!Number.isNaN(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return full;
      }
    }
    return full;
  });
}

type HtmlToken =
  | { kind: "text"; text: string }
  | { kind: "tag"; name: string; isClosing: boolean; isSelfClosing: boolean; attrs: string };

const VOID_OR_RAW_SKIP_TAGS = new Set(["script", "style", "noscript"]);

function findClosingRawTag(html: string, startIndex: number, tagName: string): number {
  const lower = html.toLowerCase();
  const needle = `</${tagName}`;
  let searchPos = startIndex;
  while (searchPos < lower.length) {
    const idx = lower.indexOf(needle, searchPos);
    if (idx === -1) return html.length;
    const afterName = idx + needle.length;
    let cursor = afterName;
    while (cursor < lower.length && /\s/.test(lower[cursor]!)) {
      cursor++;
    }
    if (lower[cursor] === ">") {
      return cursor + 1;
    }
    searchPos = afterName;
  }
  return html.length;
}

function tokenizeHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;
  const len = html.length;

  while (i < len) {
    if (html.startsWith("<!--", i)) {
      const endComment = html.indexOf("-->", i + 4);
      i = endComment === -1 ? len : endComment + 3;
      continue;
    }

    if (html[i] === "<") {
      // Find closing '>' respecting quoted attribute values
      let j = i + 1;
      let quote: string | null = null;
      while (j < len) {
        const ch = html[j]!;
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          break;
        }
        j++;
      }

      if (j >= len) {
        tokens.push({ kind: "text", text: html.slice(i) });
        break;
      }

      const rawTag = html.slice(i + 1, j).trim();
      i = j + 1;

      if (!rawTag || rawTag.startsWith("!")) {
        continue;
      }

      const isClosing = rawTag.startsWith("/");
      const isSelfClosing = !isClosing && rawTag.endsWith("/");
      const body = (isClosing ? rawTag.slice(1) : isSelfClosing ? rawTag.slice(0, -1) : rawTag).trim();

      let nameEnd = 0;
      while (nameEnd < body.length && !/\s/.test(body[nameEnd]!)) {
        nameEnd++;
      }
      const name = body.slice(0, nameEnd).toLowerCase();
      const attrs = body.slice(nameEnd).trim();

      if (!name) continue;

      if (!isClosing && VOID_OR_RAW_SKIP_TAGS.has(name)) {
        if (!isSelfClosing) {
          i = findClosingRawTag(html, i, name);
        }
        continue;
      }

      tokens.push({ kind: "tag", name, isClosing, isSelfClosing, attrs });
    } else {
      const nextLt = html.indexOf("<", i);
      const textEnd = nextLt === -1 ? len : nextLt;
      tokens.push({ kind: "text", text: html.slice(i, textEnd) });
      i = textEnd;
    }
  }

  return tokens;
}

function extractArticleTokens(tokens: HtmlToken[]): HtmlToken[] {
  const startIdx = tokens.findIndex((tok) => tok.kind === "tag" && tok.name === "article" && !tok.isClosing);
  if (startIdx === -1) return tokens;

  const inner: HtmlToken[] = [];
  let depth = 0;
  for (let i = startIdx; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (tok.kind === "tag" && tok.name === "article") {
      if (!tok.isClosing) {
        depth++;
        if (depth === 1) continue;
      } else {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth >= 1) {
      inner.push(tok);
    }
  }
  return inner;
}

function hasTextMutedClass(attrs: string): boolean {
  const lower = attrs.toLowerCase();
  let idx = lower.indexOf("class");
  while (idx !== -1) {
    const beforeOk = idx === 0 || /\s/.test(lower[idx - 1]!);
    let cursor = idx + 5;
    while (cursor < lower.length && /\s/.test(lower[cursor]!)) cursor++;
    if (beforeOk && lower[cursor] === "=") {
      cursor++;
      while (cursor < lower.length && /\s/.test(lower[cursor]!)) cursor++;
      const quote = lower[cursor];
      let val = "";
      if (quote === '"' || quote === "'") {
        const end = lower.indexOf(quote, cursor + 1);
        val = end === -1 ? lower.slice(cursor + 1) : lower.slice(cursor + 1, end);
      } else {
        let end = cursor;
        while (end < lower.length && !/\s/.test(lower[end]!)) end++;
        val = lower.slice(cursor, end);
      }
      return val.split(/\s+/).includes("text-muted");
    }
    idx = lower.indexOf("class", idx + 5);
  }
  return false;
}

function formatTableMarkdown(rows: string[][]): string {
  if (rows.length === 0) return "";
  const formatted = rows.map((cells) => `| ${cells.join(" | ")} |`);
  const firstRow = rows[0];
  if (rows.length > 1 && firstRow && firstRow.length > 0) {
    const sep = `| ${Array(firstRow.length).fill("---").join(" | ")} |`;
    formatted.splice(1, 0, sep);
  }
  return `\n\n${formatted.join("\n")}\n\n`;
}

export function htmlArticleToMarkdown(html: string): string {
  const tokens = extractArticleTokens(tokenizeHtml(html));
  const output: string[] = [];

  let inTable = false;
  let tableRows: string[][] = [];
  let currentRow: string[] | null = null;
  let currentCellParts: string[] | null = null;

  let inPre = false;
  let mutedSpanDepth = 0;
  let mutedSpanBuffer = "";

  const pushOutput = (str: string) => {
    if (mutedSpanDepth > 0) {
      mutedSpanBuffer += str;
    } else if (currentCellParts !== null) {
      currentCellParts.push(str);
    } else {
      output.push(str);
    }
  };

  for (const tok of tokens) {
    if (tok.kind === "text") {
      pushOutput(decodeHtmlEntities(tok.text));
      continue;
    }

    const { name, isClosing, attrs } = tok;

    if (name === "span") {
      if (!isClosing && !tok.isSelfClosing && (mutedSpanDepth > 0 || hasTextMutedClass(attrs))) {
        mutedSpanDepth++;
        continue;
      }
      if (isClosing && mutedSpanDepth > 0) {
        mutedSpanDepth--;
        if (mutedSpanDepth === 0) {
          const text = mutedSpanBuffer;
          mutedSpanBuffer = "";
          if (text.trim().toLowerCase() !== "empty") {
            pushOutput(text);
          }
        }
        continue;
      }
    }

    if (name === "table") {
      if (!isClosing) {
        inTable = true;
        tableRows = [];
        currentRow = null;
        currentCellParts = null;
      } else if (inTable) {
        if (currentCellParts !== null && currentRow !== null) {
          currentRow.push(currentCellParts.join(" ").replace(/\s+/g, " ").trim());
        }
        if (currentRow !== null) {
          tableRows.push(currentRow);
        }
        inTable = false;
        currentRow = null;
        currentCellParts = null;
        output.push(formatTableMarkdown(tableRows));
        tableRows = [];
      }
      continue;
    }

    if (inTable) {
      if (name === "tr") {
        if (!isClosing) {
          currentRow = [];
        } else if (currentRow !== null) {
          tableRows.push(currentRow);
          currentRow = null;
        }
        continue;
      }
      if (name === "th" || name === "td") {
        if (!isClosing) {
          currentCellParts = [];
        } else if (currentCellParts !== null && currentRow !== null) {
          currentRow.push(currentCellParts.join(" ").replace(/\s+/g, " ").trim());
          currentCellParts = null;
        }
        continue;
      }
      if (name === "br") {
        pushOutput(" ");
      }
      continue;
    }

    switch (name) {
      case "h1":
        pushOutput(isClosing ? "\n\n" : "\n\n# ");
        break;
      case "h2":
        pushOutput(isClosing ? "\n\n" : "\n\n## ");
        break;
      case "h3":
        pushOutput(isClosing ? "\n\n" : "\n\n### ");
        break;
      case "h4":
        pushOutput(isClosing ? "\n\n" : "\n\n#### ");
        break;
      case "dt":
        pushOutput(isClosing ? ":** " : "\n**");
        break;
      case "dd":
        pushOutput(isClosing ? "\n" : "");
        break;
      case "li":
        if (!isClosing) pushOutput("\n* ");
        break;
      case "p":
        pushOutput("\n\n");
        break;
      case "br":
        pushOutput("\n");
        break;
      case "strong":
      case "b":
        pushOutput("**");
        break;
      case "em":
      case "i":
        pushOutput("*");
        break;
      case "pre":
        if (!isClosing) {
          inPre = true;
          pushOutput("\n\n```\n");
        } else {
          inPre = false;
          pushOutput("\n```\n\n");
        }
        break;
      case "code":
        if (!inPre) {
          pushOutput("`");
        }
        break;
      case "figcaption":
        pushOutput(isClosing ? "*\n" : "\n*Caption: ");
        break;
      default:
        break;
    }
  }

  return output
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function resolveManualPath(options: { topic?: string; path?: string }): string {
  if (options.path !== undefined) {
    const rawPath = options.path.trim();
    if (!rawPath || rawPath.includes("\\") || rawPath.includes("?") || rawPath.includes("#") || rawPath.includes("@")) {
      throw new Error("Invalid datapack manual path.");
    }
    const trimmed = rawPath.replace(/^\/+/, "");
    const segments = trimmed.split("/");
    if (
      segments.length === 0 ||
      segments.some((seg) => !seg || seg === "." || seg === ".." || !SAFE_SEGMENT_REGEX.test(seg))
    ) {
      throw new Error("Invalid datapack manual path.");
    }
    for (let i = 0; i < segments.length - 1; i++) {
      if (segments[i]!.includes(".")) {
        throw new Error("Invalid datapack manual path.");
      }
    }
    return "/" + segments.map((seg) => encodeURIComponent(seg)).join("/");
  }

  const rawTopic = (options.topic || "overview").toLowerCase().trim();
  if (rawTopic === "overview" || rawTopic === "index" || rawTopic === "toc") {
    return "/llms.txt";
  }
  if (rawTopic === "schema") {
    return "/schema/column-fields.json";
  }
  if (rawTopic === "examples" || rawTopic === "all-formats" || rawTopic === "all-column-formats") {
    return "/examples/all-column-formats.txt";
  }

  const slug = rawTopic.startsWith("/guide/") ? rawTopic.slice("/guide/".length) : rawTopic;
  if (!SAFE_TOPIC_REGEX.test(slug)) {
    throw new Error("Invalid datapack manual topic.");
  }
  return `/guide/${encodeURIComponent(slug)}`;
}

export async function fetchDatapackManual(options: {
  topic?: string;
  path?: string;
  baseUrl?: string;
}): Promise<string> {
  const rawBase = options.baseUrl || process.env.DATAPACK_MANUAL_URL || DEFAULT_MANUAL_BASE_URL;
  let parsedBase: URL;
  try {
    parsedBase = new URL(rawBase);
  } catch {
    throw new Error("Invalid datapack manual base URL.");
  }
  if (parsedBase.protocol !== "https:" && parsedBase.protocol !== "http:") {
    throw new Error("Invalid datapack manual base URL protocol.");
  }

  const basePath = parsedBase.pathname.replace(/\/+$/, "");
  const resolvedPath = resolveManualPath(options);
  const targetUrl = new URL(`${basePath}${resolvedPath}`, parsedBase.origin);
  if (targetUrl.origin !== parsedBase.origin) {
    throw new Error("Resolved manual URL origin mismatch.");
  }

  const maxRedirects = 2;
  let currentUrl = targetUrl;
  let res = await fetch(currentUrl.href, {
    redirect: "manual",
    signal: AbortSignal.timeout(MANUAL_FETCH_TIMEOUT_MS)
  });

  for (let redirects = 0; redirects < maxRedirects && res.status >= 300 && res.status < 400; redirects++) {
    const location = res.headers.get("location");
    if (!location) break;
    const nextUrl = new URL(location, currentUrl.href);
    if (nextUrl.origin !== parsedBase.origin) {
      throw new Error("Blocked cross-origin redirect when fetching datapack manual.");
    }
    currentUrl = nextUrl;
    res = await fetch(currentUrl.href, {
      redirect: "manual",
      signal: AbortSignal.timeout(MANUAL_FETCH_TIMEOUT_MS)
    });
  }

  if (!res.ok) {
    throw new Error(`Failed to fetch datapack manual at ${currentUrl.href}: ${res.status} ${res.statusText}`);
  }

  const contentLength = Number(res.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_MANUAL_RESPONSE_BYTES) {
    throw new Error("Datapack manual response exceeds maximum allowed size.");
  }

  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();
  if (Buffer.byteLength(text, "utf8") > MAX_MANUAL_RESPONSE_BYTES) {
    throw new Error("Datapack manual response exceeds maximum allowed size.");
  }

  if (contentType.includes("text/html")) {
    return htmlArticleToMarkdown(text);
  }
  return text;
}
