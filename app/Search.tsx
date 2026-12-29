"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./icons";

/** Searches every comment; Cmd/Ctrl+K focuses it from anywhere on the page. */
export function Search() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form action="/comments" className="search" role="search">
      <Icon name="search" size={16} />
      <input ref={input} type="search" name="q" placeholder="Search comments or people" aria-label="Search comments or people" />
      <kbd>⌘K</kbd>
    </form>
  );
}
