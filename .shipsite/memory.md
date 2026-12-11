# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
_(none yet)_

## Lessons
- 2026-12-11 · Frozen-copy coverage (QA "rendered N/M frozen words") counts only visible text: accordion content must render open, hidden sections/counters don't count; and pages must never link routes the free-first launch forbids (/a — why: Run 2026-12 repair: /checkout/ rendered 117/279 frozen words because ctas/sections/FAQ sat inside closed details; the copy also linked the not-built /account/ page. Both fixed in CheckoutPage + content/checkout.json. (from run_4b084266-ffb)
- 2026-12-10 · backend-manifest.json (contract shipsite.backend-manifest.v1) must carry "backendMode": "WORKER_REQUIRED" or "STATIC_ONLY" at top level; without it the build check's backend floor fails even when worker.mjs, db/schema.sq — why: Run 2026-12-10 repair: adding db/schema.sql activated backend-behavior-smoke; the first build check failed only on missing backendMode, the second passed. (from run_51a397ba-64d)
- 2026-12-10 · 首页 h1 必须用冻结文案 “Citation generator”，品牌口号不能顶替它；主按钮色以首屏实测为准（#b42318），未就绪用 #8a3a34 而不是浅粉。 — why: 设计文档曾写 “One entry, ready to paste.” 和 #e23b2f，与已渲染草稿和冻结文案不一致，建造会跟错。 (from run_c0fc6d07-3d6-design)
