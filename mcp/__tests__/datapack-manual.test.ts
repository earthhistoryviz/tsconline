import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { htmlArticleToMarkdown, fetchDatapackManual } from "../src/mcp-helper";

describe("htmlArticleToMarkdown", () => {
  it("extracts and converts an article containing headings, contract definition list, and table", () => {
    const sampleHtml = `
      <!DOCTYPE html>
      <html>
        <head><title>Test</title></head>
        <body>
          <header><p>Ignore me</p></header>
          <article>
            <script>console.log("bad");</script>
            <h1>Block Column</h1>
            <section>
              <h2>Agent contract</h2>
              <dl>
                <div><dt>When</dt><dd>Data are named intervals.</dd></div>
                <div><dt>Emit</dt><dd>Header type block.</dd></div>
              </dl>
            </section>
            <table>
              <thead>
                <tr><th>Cell</th><th>Field</th><th>Meaning</th></tr>
              </thead>
              <tbody>
                <tr><td>A</td><td>blank</td><td>Always empty</td></tr>
                <tr><td>B</td><td>label</td><td><span class="text-muted">empty</span></td></tr>
              </tbody>
            </table>
            <p>Use <code>TOP</code> for the top boundary.</p>
          </article>
          <footer>Footer text</footer>
        </body>
      </html>
    `;

    const md = htmlArticleToMarkdown(sampleHtml);

    expect(md).toContain("# Block Column");
    expect(md).toContain("## Agent contract");
    expect(md).toContain("**When:** Data are named intervals.");
    expect(md).toContain("**Emit:** Header type block.");
    expect(md).toContain("| Cell | Field | Meaning |");
    expect(md).toContain("| --- | --- | --- |");
    expect(md).toContain("| A | blank | Always empty |");
    expect(md).toContain("| B | label |  |");
    expect(md).toContain("Use `TOP` for the top boundary.");
    expect(md).not.toContain("Ignore me");
    expect(md).not.toContain("Footer text");
    expect(md).not.toContain("bad");
  });

  it("handles html without an article tag gracefully", () => {
    const rawHtml = "<h3>Simple Header</h3><p>Simple <strong>bold</strong> paragraph.</p>";
    const md = htmlArticleToMarkdown(rawHtml);
    expect(md).toContain("### Simple Header");
    expect(md).toContain("Simple **bold** paragraph.");
  });
});

describe("fetchDatapackManual", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("resolves 'overview' topic to /llms.txt and returns plain text", async () => {
    const mockText = "# TSCreator Datapack Guide\nJuly 2019 specification";
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "text/plain; charset=utf-8" }),
      text: async () => mockText
    });

    const res = await fetchDatapackManual({ topic: "overview", baseUrl: "https://example.com" });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/llms.txt",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(res).toBe(mockText);
  });

  it("resolves 'schema' topic to /schema/column-fields.json", async () => {
    const mockJson = JSON.stringify({ spec: "TimeScale Creator datapack" });
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json; charset=utf-8" }),
      text: async () => mockJson
    });

    const res = await fetchDatapackManual({ topic: "schema", baseUrl: "https://example.com" });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/schema/column-fields.json",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(res).toBe(mockJson);
  });

  it("resolves 'examples' topic to /examples/all-column-formats.txt", async () => {
    const mockExamples = "Miocene stages\tblock\t110\n";
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "text/plain; charset=utf-8" }),
      text: async () => mockExamples
    });

    const res = await fetchDatapackManual({ topic: "examples", baseUrl: "https://example.com" });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/examples/all-column-formats.txt",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(res).toBe(mockExamples);
  });

  it("resolves specific column topic to /guide/:slug and converts HTML", async () => {
    const mockHtml = "<article><h1>Block</h1><p>Block description</p></article>";
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      text: async () => mockHtml
    });

    const res = await fetchDatapackManual({ topic: "block", baseUrl: "https://example.com" });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/guide/block",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(res).toContain("# Block");
    expect(res).toContain("Block description");
  });

  it("uses custom path if provided", async () => {
    const mockText = "custom file content";
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "text/plain" }),
      text: async () => mockText
    });

    const res = await fetchDatapackManual({
      path: "/examples/famenne-transect.txt",
      baseUrl: "https://example.com"
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/examples/famenne-transect.txt",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(res).toBe(mockText);
  });

  it("throws error when fetch returns non-200", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: "Not Found"
    });

    await expect(fetchDatapackManual({ topic: "missing", baseUrl: "https://example.com" })).rejects.toThrow(
      "Failed to fetch datapack manual at https://example.com/guide/missing: 404 Not Found"
    );
  });
});
