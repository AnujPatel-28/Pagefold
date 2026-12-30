const CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

export function sanitizePrototypeHtml(input) {
  let html = String(input || "");
  html = html.replace(/<iframe[\s\S]*?<\/iframe>/gi, "");
  html = html.replace(/<iframe[^>]*>/gi, "");
  html = html.replace(/<object[\s\S]*?<\/object>/gi, "");
  html = html.replace(/<embed[^>]*>/gi, "");
  html = html.replace(/<base\b[^>]*>/gi, "");
  html = html.replace(/<meta[^>]*http-equiv=["']?refresh["']?[^>]*>/gi, "");
  html = html.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/(href|src|action)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, '$1="#"');
  html = html.replace(/<script\b[^>]*\bsrc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)[^>]*>\s*<\/script>/gi, "");
  html = html.replace(/<link\b[^>]*>/gi, "");

  const cspTag = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (match) => `${match}${cspTag}`);
  } else if (/<html[^>]*>/i.test(html)) {
    html = html.replace(/<html[^>]*>/i, (match) => `${match}<head>${cspTag}</head>`);
  } else {
    html = `<!DOCTYPE html><html><head>${cspTag}<meta charset="utf-8"><title>Prototype</title></head><body>${html}</body></html>`;
  }
  return html;
}

export const IFRAME_SANDBOX = "allow-scripts allow-forms";
