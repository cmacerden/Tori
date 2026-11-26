"use client";
import Link from "next/link";
import { useState } from "react";
export function ClassCarousel({ classes, error }: { classes: {id:string; name:string}[]; error:boolean }) {
 const [index, setIndex] = useState(0);
 return <section id="classes" className="teacher-classes"><div className="teacher-section-heading"><h2>Your classes</h2><div className="class-arrows"><button aria-label="Previous classes" disabled={index === 0} onClick={() => setIndex(Math.max(0,index-1))}>‹</button><button aria-label="Next classes" disabled={index + 3 >= classes.length} onClick={() => setIndex(Math.min(classes.length-3,index+1))}>›</button></div></div>{error ? <p role="alert">Classes could not be loaded. Refresh to try again.</p> : classes.length ? <div className="teacher-class-grid">{classes.slice(index,index+3).map((item,i) => <Link href={'/teacher/classes/'+item.id} className="teacher-class-card" key={item.id}><div className={'teacher-class-accent teacher-accent-'+(index+i)%3}><h3>{item.name}</h3></div><p>Open classroom →</p></Link>)}</div> : <div className="teacher-empty"><h3>Your first class starts here.</h3><p>Create a class in My classes, then share its code with your students.</p></div>}</section>;
}
