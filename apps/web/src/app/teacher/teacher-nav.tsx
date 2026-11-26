"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function TeacherNav() {
 const path = usePathname();
 return <nav aria-label="Teacher classroom"><Link href="/teacher" aria-current={path === "/teacher" ? "page" : undefined}>◉　 Overview</Link><Link href="/teacher/classes" aria-current={path === "/teacher/classes" || path.startsWith("/teacher/classes/") ? "page" : undefined}>▦　 My classes</Link><Link href="/teacher/classes">▤　 Exams</Link><Link href="/teacher/classes">▥　 Reports</Link></nav>;
}
