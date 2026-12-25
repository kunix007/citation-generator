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
- 2026-12-23 · 首页视觉固定为校样红整幅背景、白色引文工作台、悬挂缩进结果和字段核对边注；参考表按 APA 7 列全作者，et al. 只用于文内引用。 — why: 本轮首页五状态绘制证明这一主体符号能同时承担品牌与结果核对；示例曾误用 et al. 缩写参考表作者，后续不得沿用。 (from run_d5e8ecf7-683-design)
- 2026-12-11 · The refunds trust page lives at /refund/ (the plan's compliance contract path); /refunds and /refunds/ are served by worker.mjs as a 308 alias to /refund/, not as a separate route — do not "add the missing /refunds page" — why: Run 2026-12-11 repair: platform re-check flagged "/refunds/ not in route set"; the page exists at /refund/, all content links point there, and the Worker alias covers the plural visitors reach for (verified 308→200). (from run_85d7d69b-3bd)

## Open issues
- 2026-12-25 · Homepage header carries the owner-authorized AccountArea sign-in control (data-shipsite-google-login, disabled "Sign-in coming soon") while the site is free-first; the platform floor free_first_entry_points therefore fai — why: Owner asked (2026-12-25) for Google sign-in on the homepage before the Client Secret could be added; GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET are now bound on both preview and production Workers per check_site_setup, but the floor's condition ("Google sign-in or  (from run_3ba1b17d-949)

## Lessons
- 2026-12-18 · Conversion experiments live only in lib/site-config.json "conversion".experiments (read at build by lib/experiments.ts); there is no runtime/KV experiment carrier. Experiment conv-export-offercard-20261217 (entry offer c — why: Run 2026-12 repair was asked to revert that experiment; three turns of evidence (tree grep, git log -S, 53 remote branches, served HTML/JS bundle grep, live browser flow) showed it never landed anywhere — the platform rolled it back before merge. (from run_ec306730-c87)
- 2026-12-11 · Frozen-copy coverage (QA "rendered N/M frozen words") counts only visible text: accordion content must render open, hidden sections/counters don't count; and pages must never link routes the free-first launch forbids (/a — why: Run 2026-12 repair: /checkout/ rendered 117/279 frozen words because ctas/sections/FAQ sat inside closed details; the copy also linked the not-built /account/ page. Both fixed in CheckoutPage + content/checkout.json. (from run_4b084266-ffb)
- 2026-12-10 · backend-manifest.json (contract shipsite.backend-manifest.v1) must carry "backendMode": "WORKER_REQUIRED" or "STATIC_ONLY" at top level; without it the build check's backend floor fails even when worker.mjs, db/schema.sq — why: Run 2026-12-10 repair: adding db/schema.sql activated backend-behavior-smoke; the first build check failed only on missing backendMode, the second passed. (from run_51a397ba-64d)
- 2026-12-10 · 首页 h1 必须用冻结文案 “Citation generator”，品牌口号不能顶替它；主按钮色以首屏实测为准（#b42318），未就绪用 #8a3a34 而不是浅粉。 — why: 设计文档曾写 “One entry, ready to paste.” 和 #e23b2f，与已渲染草稿和冻结文案不一致，建造会跟错。 (from run_c0fc6d07-3d6-design)
