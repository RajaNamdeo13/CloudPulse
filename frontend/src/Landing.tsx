import React, { useEffect } from 'react';
import { Clouds, Logo } from './Sky';
const loop = [['detect', 'Detect', 'Real HTTP checks record status and response time. Three bad checks in a row open an incident.'], ['explain', 'Explain', 'See the actual error, the usual response time and whether this happened before.'], ['recover', 'Recover', 'Follow a checklist. Recovery steps are ticked only by real health checks.'], ['learn', 'Learn', 'Copy a written incident report, with timings, once the service is back.']];
export default function Landing({ start }: { start: (register: boolean) => void }) {
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.2 });
    document.querySelectorAll('.reveal').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);
  const spot = (e: React.MouseEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`); };
  return <div className="landing">
    <header className="night" onMouseMove={spot}>
      <nav><Logo /><div className="links">{loop.map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}</div><span><button className="glass" onClick={() => start(false)}>Sign in</button> <button className="white" onClick={() => start(true)}>Start free</button></span></nav>
      <h1><span className="line">Know when it breaks.</span><br /><span className="line d2">Know how to fix it.</span></h1>
      <p>CloudPulse watches your services, explains each failure with evidence and confirms the recovery for you.</p>
      <button className="white cta" onClick={() => start(true)}>Start monitoring</button>
      <div className="frame"><div className="window"><small>Sample incident</small><h3>Checkout API: Server error</h3><svg className="beat" viewBox="0 0 200 40" aria-hidden="true"><polyline points="0,20 40,20 55,20 62,4 72,36 80,20 120,20 135,20 142,8 152,32 160,20 200,20" /></svg><p className="t t1">✓ Acknowledge</p><p className="t t2">✓ Investigate the application logs</p><p className="t t3">✓ Fix or roll back</p><p className="live t t4">● Waiting for 3 healthy checks</p></div></div>
      <Clouds />
    </header>
    <section className="day"><h2 className="giant reveal">CLOUDPULSE</h2><Clouds /></section>
    <section className="steps">{loop.map(([id, title, text], n) => <article className="reveal" style={{ transitionDelay: `${n * 0.12}s` }} id={id} key={id}><b>{n + 1}</b><h3>{title}</h3><p>{text}</p></article>)}</section>
    <footer><Logo /><span>Detect, explain, recover, learn.</span></footer>
  </div>;
}