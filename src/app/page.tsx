import Link from "next/link";
import { getRootDomain } from "@/lib/constants";

export default function HomePage() {
  const rootDomain = getRootDomain();

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-6 py-12">
      <header className="flex items-center justify-between border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 font-bold text-white">
            P
          </span>
          <span className="text-xl font-bold tracking-tight">Pockify</span>
        </div>
        <nav className="flex items-center gap-4 text-sm font-medium">
          <Link href="/dashboard" className="text-slate-600 hover:text-slate-900">
            Merchant Dashboard
          </Link>
          <Link href="/account" className="text-slate-600 hover:text-slate-900">
            My Orders
          </Link>
          <Link href="/admin" className="text-slate-600 hover:text-slate-900">
            Admin
          </Link>
          <Link
            href="/auth/sign-in"
            className="rounded-lg bg-slate-900 px-4 py-2 text-white hover:bg-slate-800"
          >
            Sign In
          </Link>
        </nav>
      </header>

      <section className="my-12 space-y-6">
        <div className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
          14-Day MVP Foundation • Pakistan-First COD + Universal MCP
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Launch your storefront. Get discovered by AI shoppers.
        </h1>
        <p className="max-w-2xl text-lg text-slate-600">
          Every Pakistani merchant gets an instant subdomain storefront at{" "}
          <code className="rounded bg-slate-200 px-1.5 py-0.5 text-sm font-medium text-slate-900">
            yourstore.{rootDomain}
          </code>{" "}
          plus unbiased, evidence-backed product discovery via Pockify&apos;s Remote
          MCP Server at{" "}
          <code className="rounded bg-slate-200 px-1.5 py-0.5 text-sm font-medium text-slate-900">
            /mcp/v1
          </code>
          .
        </p>

        <div className="grid gap-4 pt-4 sm:grid-cols-3">
          <Link
            href="/dashboard"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-600"
          >
            <h2 className="font-semibold text-slate-900">Merchant Dashboard</h2>
            <p className="mt-1 text-sm text-slate-600">
              Create isolated stores, manage products, variations, and COD orders.
            </p>
          </Link>

          <Link
            href="/store/urbanwear"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-600"
          >
            <h2 className="font-semibold text-slate-900">Demo Storefront</h2>
            <p className="mt-1 text-sm text-slate-600">
              Preview the seeded <strong>UrbanWear Lahore</strong> storefront shell.
            </p>
          </Link>

          <Link
            href="/admin"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-600"
          >
            <h2 className="font-semibold text-slate-900">Admin Panel</h2>
            <p className="mt-1 text-sm text-slate-600">
              Approve AI Discovery Verified stores, Master Categories, and moderation.
            </p>
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-200 pt-6 text-xs text-slate-500">
        Pockify MVP • Cash on Delivery (PKR) • Universal Remote MCP Server (/mcp/v1)
      </footer>
    </main>
  );
}
