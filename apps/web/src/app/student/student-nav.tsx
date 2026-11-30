"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function StudentNav() {
 const path = usePathname();
 return <nav aria-label="Student classroom"><Link href="/student" aria-current={path === "/student" ? "page" : undefined}>◉　 Overview</Link><Link href="/student/classes" aria-current={path.startsWith("/student/classes") ? "page" : undefined}>▦　 My classes</Link><Link href="/student/grades" aria-current={path === "/student/grades" ? "page" : undefined}>▤　 Grades</Link><Link href="/student/extension" aria-current={path === "/student/extension" ? "page" : undefined}>◇　 Extension setup</Link></nav>;
}
