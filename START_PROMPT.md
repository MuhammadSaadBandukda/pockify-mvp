# Initial Prompt for Your New Pockify MVP Coding Chat

> **How to use:** Open `D:\Personal\projects\pockify\prd\pockify-mvp` as your workspace in a new Antigravity chat, then copy and paste the prompt below!
> *(Your `AGENTS.md`, `.agents/rules/`, `.agents/skills/`—including `build-mcp-server`, `build-mcp-app`, `build-mcpb`, `pockify-multi-tenant-guard`, and `pockify-mcp-commerce`—will load automatically.)*

---

## Copy-Paste Prompt

```text
We are starting the 14-day MVP build for **Pockify** (Pakistan-first, multi-tenant e-commerce storefront platform + Universal Remote MCP Server for third-party LLMs like Claude and ChatGPT).

First, read `docs/mvp-14-day-requirements.md` completely. All requirements, scope boundaries, and MVP defaults in that document are locked and confirmed (including deploying on Vercel with 1 Pockify-owned custom domain for wildcard subdomains `*.<domain>`).

Our team context:
- 5 members total: 2–3 junior developers + 2 non-developers (we have senior mentors we can consult when needed).
- Timeline: 14 days to a live, tested, demo-ready MVP prototype.
- Keep the architecture a clean, modular monolith (no premature microservices) and explain key security/architecture decisions clearly so our junior devs can maintain it confidently.

Before writing application code, please do Step 1 only:
1. Recommend the simplest, fastest, production-clean tech stack for our 14-day MVP on Vercel (for example: Next.js App Router + TypeScript + PostgreSQL/neon + Prisma/Drizzle + neon Auth + official TypeScript MCP SDK) and ask me to confirm our exact stack & domain name (plus which stack our 2–3 junior developers already know best).
2. Propose a clean folder structure for this repository (keeping our existing `AGENTS.md`, `.agents/`, and `docs/` folders untouched!) and outline our exact Day 1–2 foundation tasks (DB schema, auth, tenant middleware, wildcard subdomain routing, and Day 2 "Hello World" Remote MCP endpoint test).

Do not scaffold or write app code until I confirm the tech stack and folder plan.
```
