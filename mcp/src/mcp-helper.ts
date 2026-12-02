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

const DEFAULT_MANUAL_BASE_URL = "https://thunder-garden-otter-forge.grok.me";

export function htmlArticleToMarkdown(html: string): string {
  const match = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  let content = match && match[1] ? match[1] : html;

  content = content.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "");

  content = content.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, table) => {
    const rows: string[] = [];
    const trMatches = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (const tr of trMatches) {
      const cells: string[] = [];
      const cellMatches = tr.match(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi) || [];
      for (const c of cellMatches) {
        const text = c
          .replace(/<span class="text-muted">\s*empty\s*<\/span>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        cells.push(text);
      }
      rows.push("| " + cells.join(" | ") + " |");
    }
    const firstRow = rows[0];
    if (rows.length > 1 && firstRow) {
      const colCount = firstRow.split("|").length - 2;
      rows.splice(1, 0, "| " + Array(colCount).fill("---").join(" | ") + " |");
    }
    return "\n\n" + rows.join("\n") + "\n\n";
  });

  content = content
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, "\n\n#### $1\n\n")
    .replace(/<dt[^>]*>([\s\S]*?)<\/dt>/gi, "\n**$1:** ")
    .replace(/<dd[^>]*>([\s\S]*?)<\/dd>/gi, "$1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n* $1")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "\n\n$1\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/gi, "\n*Caption: $1*\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return content;
}

export async function fetchDatapackManual(options: {
  topic?: string;
  path?: string;
  baseUrl?: string;
}): Promise<string> {
  const base = (options.baseUrl || process.env.DATAPACK_MANUAL_URL || DEFAULT_MANUAL_BASE_URL).replace(/\/+$/, "");

  let resolvedPath = options.path;
  if (!resolvedPath) {
    const topic = (options.topic || "overview").toLowerCase().trim();
    if (topic === "overview" || topic === "index" || topic === "toc") {
      resolvedPath = "/llms.txt";
    } else if (topic === "schema") {
      resolvedPath = "/schema/column-fields.json";
    } else if (topic === "examples" || topic === "all-formats" || topic === "all-column-formats") {
      resolvedPath = "/examples/all-column-formats.txt";
    } else {
      resolvedPath = topic.startsWith("/guide/") ? topic : `/guide/${topic}`;
    }
  }

  if (!resolvedPath.startsWith("/")) resolvedPath = `/${resolvedPath}`;
  const url = `${base}${resolvedPath}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch datapack manual at ${url}: ${res.status} ${res.statusText}`);
  }

  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();

  if (contentType.includes("text/html")) {
    return htmlArticleToMarkdown(text);
  }
  return text;
}
