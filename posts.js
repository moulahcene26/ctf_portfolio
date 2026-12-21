/* ------------------------------------------------------------------
   posts.js - the blog index.
   to publish a new post:
     1. create posts/<slug>/index.md   (plain markdown, images beside it)
     2. add an object to the top of this list
     3. commit & push. that's the whole pipeline.

   optional per-post fields:
     thumb: "path/to/image.jpg"  -> shows a thumbnail on the index.
            path is relative to the site root (e.g. "posts/<slug>/thumb.jpg").
     subtitle: "one line"        -> shown under the title on the post page.
     author: "name"              -> byline on the post page + author metadata.
   ------------------------------------------------------------------ */

const POSTS = [
  {
    slug: "no-ai-ctf-bsides-algiers-2026",
    title: "We Hosted a No-AI CTF and 173 Teams Were Caught Cheating",
    subtitle: "How I used network monitoring, traffic correlation and an agentic investigation pipeline to investigate cheating at BSides Algiers 2026.",
    author: "bl0rph",
    date: "2026-12-21",
    tags: ["ctf", "anti_cheating"],
    summary: "How I investigated cheating at BSides Algiers 2026 using challenge traffic, honeypots, log correlation and an agentic investigation pipeline powered by Claude Opus 5.5.",
    thumb: "bsides_algiers.png",
  },
  {
    slug: "leaky-avatar",
    title: "Leaky Avatar : file read",
    date: "2026-07-18",
    tags: ["bug_bounty"],
    summary: "this is how I pulled a critical file read on a bb target by changing my avatar",
    thumb: "draw_me_your_secrets.png",
  },
];
