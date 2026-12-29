"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Overview", icon: "chart" },
  { href: "/comments", label: "Comments", icon: "chat" },
  { href: "/people", label: "People", icon: "people" },
  { href: "/automations", label: "Automations", icon: "bolt" },
];
const SUB = [
  { href: "/automations", label: "All automations" },
  { href: "/automations/new", label: "New from a reel" },
  { href: "/automations/next-reel", label: "Next reel" },
  { href: "/automations/dm-new", label: "DM or story reply" },
];

/** Sidebar on a computer, floating dock on a phone. */
export function Nav() {
  const path = usePathname();
  const isNew = SUB.slice(1).some((s) => s.href === path);
  return (
    <nav aria-label="Main">
      {LINKS.map((l) => {
        const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={on ? "nav active" : "nav"} aria-current={path === l.href ? "page" : undefined}>
            <Icon name={l.icon} />
            <span>{l.label}</span>
          </Link>
        );
      })}
      <div className="subnav">
        {SUB.map((s) => {
          const on = s.href === "/automations" ? path.startsWith(s.href) && !isNew : path === s.href;
          return <Link key={s.href} href={s.href} className={on ? "active" : ""} aria-current={path === s.href ? "page" : undefined}>{s.label}</Link>;
        })}
      </div>
    </nav>
  );
}
