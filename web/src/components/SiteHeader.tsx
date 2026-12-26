"use client";

import { Drop } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useWords } from "@/lib/useWords";

function Links() {
  const path = usePathname();
  return <LinkList path={path} />;
}

function LinkList({ path }: { path: string | null }) {
  const { w } = useWords();
  const links = [
    ["/control", "Control room"],
    ["/lab", "Lab"],
    ["/ledger", w("ledger", true)],
    ["/storm", w("storm", true)],
    ["/method", "Method"],
  ];
  return (
    <nav aria-label="Pages" className="order-last flex w-full gap-0.5 overflow-x-auto sm:order-none sm:w-auto">
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className={`shrink-0 rounded-md px-2 py-1.5 text-sm font-semibold ${path === href ? "bg-white text-indigo-900" : "text-indigo-100 hover:bg-white/10 hover:text-white"}`}
        >
          {label}
        </Link>
      ))}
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
      className="flex min-h-9 items-center gap-2 whitespace-nowrap text-sm font-semibold text-indigo-100 hover:text-white"
    >
      <span aria-hidden="true" className={`relative h-4 w-7 rounded-full ${arrakis ? "bg-stone-400" : "bg-white/30"}`}>
        <span className={`absolute top-0.5 size-3 rounded-full bg-white transition-all ${arrakis ? "left-3.5" : "left-0.5"}`} />
      </span>
      Arrakis names
    </button>
  );
}

/** The indigo bar every desk page shares. `children` sits at its right end. */
export function SiteHeader({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return (
    <header
      className={`on-dark flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 bg-indigo-900 px-4 py-2 text-white ${className}`}
    >
      <Link href="/" className="flex items-baseline gap-2 text-xl font-bold tracking-wide">
        <Drop weight="fill" aria-hidden="true" className="self-center text-stone-400" size={20} />
        JAL SAKSHI
        <span lang="hi" className="text-base font-medium text-indigo-100">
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
