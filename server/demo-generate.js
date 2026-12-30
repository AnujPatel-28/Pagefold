function page({ title, css, body, script = "" }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>${css}</style>
</head>
<body>
${body}
${script ? `<script>${script}</script>` : ""}
</body>
</html>`;
}

const northlineCss = `
  :root { --clay:#b5694a; --oat:#f3eadc; --ink:#241c16; --fog:#d9cbb8; }
  * { box-sizing:border-box; }
  body { margin:0; font-family: Georgia, serif; background:var(--oat); color:var(--ink); }
  header { display:flex; justify-content:space-between; align-items:center; padding:20px 28px; border-bottom:1px solid var(--fog); }
  nav a { margin-left:16px; color:var(--ink); text-decoration:none; }
  .hero { padding:72px 28px 48px; max-width:760px; }
  h1 { font-size:clamp(40px, 7vw, 72px); line-height:0.95; margin:0 0 16px; }
  .lede { font-size:20px; max-width:36ch; }
  section { padding:36px 28px; }
  h2 { font-size:28px; margin:0 0 18px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:16px; }
  .card { background:#fffaf3; border:1px solid var(--fog); padding:18px; min-height:140px; }
  .tag { display:inline-block; background:var(--clay); color:white; font-size:12px; padding:3px 8px; letter-spacing:.04em; }
  .hours { display:grid; gap:6px; }
  button, .btn { background:var(--ink); color:var(--oat); border:0; padding:10px 14px; cursor:pointer; font:inherit; }
  footer { padding:24px 28px; border-top:1px solid var(--fog); }
  @media (max-width: 640px) { header { flex-direction:column; align-items:flex-start; gap:10px; } nav a { margin:0 12px 0 0; } }
`;

function northlineHtml(revised) {
  const heroExtra = revised
    ? `<p class="lede">Saturday wheel workshops run at 10am. Six seats, clay included.</p>`
    : `<p class="lede">Small-batch tableware from a two-person studio.</p>`;
  const shop = revised
    ? `<article class="card"><span class="tag">Bestseller</span><h3>Harbor Bowl</h3><p>Wide rim, lake-clay glaze.</p></article>
       <article class="card"><h3>Fog Mug</h3><p>Quiet breakfast cup.</p></article>
       <article class="card"><h3>Night Plate</h3><p>Dark rim, oat center.</p></article>`
    : `<article class="card"><h3>Fog Mug</h3><p>Quiet breakfast cup.</p></article>
       <article class="card"><h3>Harbor Bowl</h3><p>Wide rim, lake-clay glaze.</p></article>
       <article class="card"><h3>Night Plate</h3><p>Dark rim, oat center.</p></article>`;
  const workshopNote = revised
    ? `<p>Workshops sell out two weeks ahead. Saturday 10am · $85 · max 6 people.</p>`
    : `<p>Saturday 10am · $85 · max 6 people.</p>`;
  const hours = revised
    ? `<div class="hours"><div>Thursday 11–5</div><div>Friday 11–5</div><div>Saturday 11–5</div><div>Sunday 11–5</div></div>`
    : `<p>Thursday–Sunday 11–5</p>`;
  return page({
    title: "Northline Ceramics",
    css: northlineCss,
    body: `
      <header>
        <strong>Northline Ceramics</strong>
        <nav><a href="#shop">Shop</a><a href="#workshops">Workshops</a><a href="#visit">Visit</a></nav>
      </header>
      <div class="hero">
        <h1>Clay, fired slowly on the lake.</h1>
        ${heroExtra}
      </div>
      <section id="shop"><h2>Shop</h2><div class="grid">${shop}</div></section>
      <section id="workshops"><h2>Workshops</h2>${workshopNote}<p><button type="button" id="hold">Hold a Saturday seat</button></p><p id="hold-msg" hidden>Seat holds are noted in the studio book. This prototype does not send a reservation.</p></section>
      <section id="visit"><h2>Visit</h2><p>18 Pier Road, Duluth</p>${hours}</section>
      <footer>Northline Ceramics · Duluth</footer>
    `,
    script: `document.getElementById("hold").addEventListener("click", function () { document.getElementById("hold-msg").hidden = false; });`,
  });
}

const marigoldCss = `
  :root { --rye:#5c3b24; --marigold:#e0a126; --cream:#f7f0e4; }
  * { box-sizing:border-box; }
  body { margin:0; font-family: Palatino, "Palatino Linotype", serif; background:var(--cream); color:var(--rye); }
  header { padding:22px 28px; background:var(--rye); color:var(--cream); display:flex; justify-content:space-between; gap:16px; flex-wrap:wrap; }
  main { padding:32px 28px 48px; max-width:820px; }
  h1 { font-size:clamp(36px, 6vw, 58px); margin:0 0 8px; }
  .bake { display:grid; gap:12px; margin:24px 0; }
  .row { display:flex; justify-content:space-between; border-bottom:1px solid #e2d3bc; padding:10px 0; gap:12px; }
  .note { background:#fff7df; border-left:4px solid var(--marigold); padding:12px 14px; }
  .sold { color:#8a4b12; font-size:14px; }
  button { background:var(--marigold); border:0; padding:10px 14px; font:inherit; cursor:pointer; }
`;

function marigoldHtml(revised) {
  const headerHours = revised ? `<div>Tue–Sun 7am–2pm · Closed Mondays</div>` : `<div>Neighborhood bakery</div>`;
  const bunNote = revised ? `<div class="sold">Often sold out after 10am</div>` : "";
  const preorder = revised
    ? `<p class="note"><strong>Tart preorder:</strong> Plum Tart needs 24 hours notice.</p>`
    : `<p>Tarts need 24 hours notice.</p>`;
  return page({
    title: "Marigold & Rye",
    css: marigoldCss,
    body: `
      <header>
        <strong>Marigold & Rye</strong>
        ${headerHours}
      </header>
      <main>
        <h1>Rye, cardamom, and the morning bake.</h1>
        <p>402 Alder Street, corner of 4th and Alder.</p>
        ${revised ? "" : "<p>Tuesday–Sunday 7am–2pm. Closed Mondays.</p>"}
        <div class="bake">
          <div class="row"><div>Country Rye</div><div>$9</div></div>
          <div class="row"><div>Cardamom Bun ${bunNote}</div><div>$4.50</div></div>
          <div class="row"><div>Plum Tart</div><div>$7</div></div>
        </div>
        ${preorder}
        <p><button type="button" id="hello">Ask about today's bake</button></p>
        <p id="hello-msg" hidden>The counter can answer bake questions in person. This prototype has no checkout.</p>
      </main>
    `,
    script: `document.getElementById("hello").addEventListener("click", function () { document.getElementById("hello-msg").hidden = false; });`,
  });
}

const brightCss = `
  :root { --teal:#0f4c4c; --paper:#f7f4ee; --amber:#d0892b; }
  * { box-sizing:border-box; }
  body { margin:0; font-family: "Trebuchet MS", sans-serif; background:var(--paper); color:#173333; }
  header, main, footer { padding:28px; }
  header { background:var(--teal); color:white; }
  h1 { font-size:clamp(34px, 6vw, 56px); margin:8px 0; }
  .subjects, .formats { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; }
  .card { background:white; padding:16px; border-top:4px solid var(--amber); }
  form { display:grid; gap:10px; max-width:420px; }
  input, select, textarea, button { font:inherit; padding:8px; }
  button { background:var(--teal); color:white; border:0; cursor:pointer; }
`;

function brightpathHtml(revised) {
  const free = revised ? `<p>First session free · $40 after that</p>` : "";
  const subjects = revised
    ? `<article class="card"><h3>Algebra readiness</h3></article>
       <article class="card"><h3>Essay structure</h3></article>
       <article class="card"><h3>Study habits</h3></article>`
    : `<article class="card"><h3>Study habits</h3></article>
       <article class="card"><h3>Algebra readiness</h3></article>
       <article class="card"><h3>Essay structure</h3></article>`;
  const formatField = revised
    ? `<label>Preferred format <select name="format"><option>Library annex</option><option>Online</option></select></label>`
    : "";
  return page({
    title: "Brightpath Tutoring",
    css: brightCss,
    body: `
      <header>
        <div>Brightpath Tutoring</div>
        <h1>After-school help that sticks.</h1>
        ${free}
      </header>
      <main>
        <h2>Subjects</h2>
        <div class="subjects">${subjects}</div>
        <h2>Formats</h2>
        <div class="formats">
          <article class="card"><h3>Library annex</h3><p>Weekdays 4–6pm</p></article>
          <article class="card"><h3>Online</h3><p>Sunday 3–5pm</p></article>
        </div>
        <h2>Parent inquiry</h2>
        <form id="inquiry">
          <label>Name <input name="name" required /></label>
          <label>Student grade <input name="grade" required /></label>
          ${formatField}
          <label>Note <textarea name="note" rows="3"></textarea></label>
          <button type="submit">Send inquiry</button>
        </form>
        <p id="form-msg" hidden>Thanks. This prototype keeps the note on the page and does not submit it.</p>
        <p>$40 per session. First session free. Brightpath does not promise grade guarantees.</p>
      </main>
    `,
    script: `document.getElementById("inquiry").addEventListener("submit", function (event) { event.preventDefault(); document.getElementById("form-msg").hidden = false; });`,
  });
}

const GENERATORS = {
  "northline-ceramics": {
    html: northlineHtml,
    v1: {
      steps: [
        "Read the Northline Ceramics brief.",
        "Pulled the required hero line, shop pieces, workshop details, and visit facts.",
        "Built a one-page studio layout with Shop, Workshops, and Visit.",
      ],
      decisions: [
        {
          decision: "Use a quiet clay, oat, and ink palette with typographic layout.",
          briefQuote: "The site should feel like a quiet studio, not a gift shop. Use warm clay, oat, and ink colors.",
        },
        {
          decision: "Keep navigation to Shop, Workshops, and Visit.",
          briefQuote: "Please keep the navigation simple: Shop, Workshops, Visit.",
        },
        {
          decision: "Lead with the requested hero line.",
          briefQuote: 'A homepage hero with the line "Clay, fired slowly on the lake."',
        },
        {
          decision: "Skip photography and use illustrated cards.",
          briefQuote: "Do not use stock photography. Illustrated or typographic layouts are fine.",
        },
      ],
    },
    v2: {
      steps: [
        "Read round 1 feedback against version 1.",
        "Added workshop context under the hero and marked Harbor Bowl as the bestseller.",
        "Split visit hours into a scannable list and flagged the wholesale question.",
      ],
      decisions: [
        {
          decision: "Add a Saturday workshop sentence under the hero.",
          briefQuote: "The hero feels too sparse. Add a short sentence about the Saturday workshops under the headline.",
        },
        {
          decision: "List Harbor Bowl first and mark it as the bestseller.",
          briefQuote: "Harbor Bowl should be listed first and marked as the studio bestseller.",
        },
        {
          decision: "Show visit hours as separate day rows for phone scanning.",
          briefQuote: "Can you make the Visit hours easier to scan on a phone?",
        },
      ],
      comments: [
        {
          comment: "The hero feels too sparse. Add a short sentence about the Saturday workshops under the headline.",
          status: "addressed",
          note: "Added a Saturday workshop sentence under the hero line.",
        },
        {
          comment: "Harbor Bowl should be listed first and marked as the studio bestseller.",
          status: "addressed",
          note: "Harbor Bowl now leads the shop grid with a Bestseller tag.",
        },
        {
          comment: "Please add a note that workshops sell out two weeks ahead.",
          status: "addressed",
          note: "The Workshops section now says sessions sell out two weeks ahead.",
        },
        {
          comment: "Can you make the Visit hours easier to scan on a phone?",
          status: "addressed",
          note: "Hours are listed as one row per day.",
        },
        {
          comment: "We might want a wholesale page later. Not sure yet.",
          status: "needs_clarification",
          note: "Wholesale is undecided, so the prototype leaves it out until the studio confirms.",
        },
      ],
    },
  },
  "marigold-rye": {
    html: marigoldHtml,
    v1: {
      steps: [
        "Read the Marigold & Rye brief.",
        "Built a one-page bake list with hours, address, and the tart preorder note.",
      ],
      decisions: [
        {
          decision: "Use rye brown, marigold, and cream.",
          briefQuote: "Colors: rye brown, marigold, cream.",
        },
        {
          decision: "Keep the site to one page with no checkout.",
          briefQuote: "Keep it to one page. No online checkout yet.",
        },
        {
          decision: "List the three bakes with the prices from the brief.",
          briefQuote: "Today's bake list with prices: Country Rye $9, Cardamom Bun $4.50, Plum Tart $7.",
        },
      ],
    },
    v2: {
      steps: [
        "Read bakery feedback against version 1.",
        "Moved hours into the header and added the cardamom sell-out note.",
        "Turned the tart preorder into a callout and left allergens open.",
      ],
      decisions: [
        {
          decision: "Place hours in the header.",
          briefQuote: "Please put the hours in the header so regulars see them immediately.",
        },
        {
          decision: "Make the tart preorder a distinct callout.",
          briefQuote: "The plum tart preorder line is easy to miss. Make it a distinct callout.",
        },
      ],
      comments: [
        {
          comment: "Please put the hours in the header so regulars see them immediately.",
          status: "addressed",
          note: "Hours now sit in the header.",
        },
        {
          comment: "Cardamom Bun is sold out most days after 10am. Add that note.",
          status: "addressed",
          note: "Added an after-10am sell-out note under Cardamom Bun.",
        },
        {
          comment: "The plum tart preorder line is easy to miss. Make it a distinct callout.",
          status: "addressed",
          note: "The preorder line is now a marigold callout.",
        },
        {
          comment: "Can the bake list show allergens? We have not finalized the allergen sheet.",
          status: "needs_clarification",
          note: "Allergens stay off the page until the bakery finalizes the sheet.",
        },
      ],
    },
  },
  "brightpath-tutoring": {
    html: brightpathHtml,
    v1: {
      steps: [
        "Read the Brightpath Tutoring brief.",
        "Built a parent-facing landing page with subjects, formats, pricing, and an inquiry form.",
      ],
      decisions: [
        {
          decision: "Use the requested headline.",
          briefQuote: 'Headline: "After-school help that sticks."',
        },
        {
          decision: "Use deep teal, paper white, and a small amber accent.",
          briefQuote: "Colors: deep teal, paper white, a small amber accent.",
        },
        {
          decision: "Avoid grade guarantees.",
          briefQuote: "Do not promise grade guarantees.",
        },
      ],
    },
    v2: {
      steps: [
        "Read tutoring feedback against version 1.",
        "Moved the free first session near the headline and added a format field.",
        "Reordered subjects and left the sibling question open.",
      ],
      decisions: [
        {
          decision: "Mention the free first session near the headline.",
          briefQuote: "Please mention that the first session is free near the headline, not only in the footer.",
        },
        {
          decision: "Ask for annex or online on the inquiry form.",
          briefQuote: "The inquiry form should ask for a preferred format: annex or online.",
        },
        {
          decision: "Move Study habits to the end of the subject list.",
          briefQuote: "Study habits can sit last in the subject list.",
        },
      ],
      comments: [
        {
          comment: "Parents asked whether siblings can share a session. We have not decided.",
          status: "needs_clarification",
          note: "Sibling sessions stay unmentioned until Brightpath decides the policy.",
        },
        {
          comment: "Please mention that the first session is free near the headline, not only in the footer.",
          status: "addressed",
          note: "The header now says the first session is free.",
        },
        {
          comment: "The inquiry form should ask for a preferred format: annex or online.",
          status: "addressed",
          note: "The form includes a preferred format field.",
        },
        {
          comment: "Study habits can sit last in the subject list.",
          status: "addressed",
          note: "Study habits now sits last.",
        },
      ],
    },
  },
};

export function generateDemoVersion(slug, versionNumber) {
  const generator = GENERATORS[slug];
  if (!generator) throw new Error(`Unknown demo project ${slug}`);
  const revised = versionNumber > 1;
  const pack = revised ? generator.v2 : generator.v1;
  return {
    title: slug,
    html: generator.html(revised),
    decisions: pack.decisions,
    comments: pack.comments || [],
    steps: pack.steps,
  };
}
