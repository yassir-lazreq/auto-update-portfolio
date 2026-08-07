import { describe, expect, it } from "vitest";
import { sanitizeMarkdown } from "./sanitize";

describe("sanitizeMarkdown", () => {
  it("strips the style attribute (CSS injection regression)", () => {
    const html = sanitizeMarkdown(
      '<p style="background:url(javascript:alert(1));color:red">hello</p>'
    );
    expect(html).not.toContain("style");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("hello");
  });

  it("strips inline styles on other elements", () => {
    const html = sanitizeMarkdown('<span style="color:red" title="ok">hi</span>');
    expect(html).not.toContain("style=");
    expect(html).toContain("hi");
  });

  it("strips event handler attributes", () => {
    const html = sanitizeMarkdown('<img src="x" onerror="alert(1)">');
    expect(html).not.toMatch(/on\w+\s*=/i);
  });

  it("strips javascript: and data: URLs from links", () => {
    const html = sanitizeMarkdown(
      "[x](javascript:alert(1)) [y](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)"
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:");
  });

  it("strips script, iframe and event-driven media tags", () => {
    const html = sanitizeMarkdown(
      "<script>alert(1)</script><iframe src='https://evil.com'></iframe><p>ok</p>"
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<iframe");
    expect(html).toContain("ok");
  });

  it("strips svg and math mXSS payloads", () => {
    expect(sanitizeMarkdown('<svg onload="alert(1)"></svg>')).not.toContain("<svg");
    const mXss =
      '<math><mtext><table><mglyph><style><!--</style><img title="--><img src=1 onerror=alert(1)>">';
    const html = sanitizeMarkdown(mXss);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<style/i);
  });

  it("keeps safe formatting and link text", () => {
    const html = sanitizeMarkdown("**bold** and [repo](https://github.com/example)");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('href="https://github.com/example"');
  });
});