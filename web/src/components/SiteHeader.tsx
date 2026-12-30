"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Mark } from "@/components/ui/Tank";
import { useWords } from "@/lib/useWords";

function Links() {
  const path = usePathname();
  return <LinkList path={path} />;
}

function LinkList({ path }: { path: string | null }) {
  const links = [
    ["/control", "Console"],
    ["/lab", "Scenario lab"],
    ["/method", "Method"],
    ["/video", "Demo video"],
  ];
  const look = "flex min-h-8 shrink-0 items-center rounded-md px-2.5 text-body pointer-coarse:min-h-11";
  const rest = "text-ink-500 hover:bg-cloth-50 hover:text-indigo-900";
  return (
    <nav aria-label="Pages" className="order-last flex w-full gap-0.5 overflow-x-auto sm:order-none sm:w-auto">
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className={`${look} ${path === href ? "bg-indigo-50 font-medium text-indigo-600" : rest}`}
        >
          {label}
        </Link>
      ))}
      {/* A PDF, so a plain link: the router cannot open it, and a new tab keeps the site in place. */}
      <a href="/research" target="_blank" rel="noopener" className={`${look} ${rest}`}>
        Research
      </a>
    </nav>
  );
}

export function ArrakisSwitch() {
  const { arrakis, toggle } = useWords();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={arrakis}
      onClick={toggle}
      className="flex min-h-7 items-center gap-2.5 whitespace-nowrap text-note text-ink-500 hover:text-indigo-900 pointer-coarse:min-h-11"
    >
      <span aria-hidden="true" className={`relative h-4 w-7 rounded-full transition-colors duration-150 ${arrakis ? "bg-stone-400" : "bg-line-strong"}`}>
        <span className={`absolute left-0.5 top-0.5 size-3 rounded-full bg-white transition-transform duration-150 ${arrakis ? "translate-x-3" : ""}`} />
      </span>
      Arrakis names
    </button>
  );
}

/** The bar every page outside the console shares. `children` sits at its right end. */
export function SiteHeader({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return (
    <header className={`flex min-h-14 flex-wrap items-center gap-x-5 gap-y-1 border-b border-line bg-white px-4 py-1.5 sm:px-6 ${className}`}>
      <Link href="/" className="flex items-center gap-2.5 text-[16px] font-semibold tracking-[0.02em]">
        <Mark />
        JAL SAKSHI
        <span lang="hi" className="text-body font-normal tracking-normal text-ink-500">
          जल साक्षी
        </span>
      </Link>
      <Suspense fallback={<LinkList path={null} />}>
        <Links />
      </Suspense>
      <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        {children ?? <ArrakisSwitch />}
      </div>
    </header>
  );
}
