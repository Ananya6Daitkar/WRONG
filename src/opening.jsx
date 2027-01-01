import {useEffect,useState,useRef} from 'react';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {matrix} from '../app/rescue-matrix.js';
import {makeBatch,planBatch} from '../app/rescue.js';
gsap.registerPlugin(ScrollTrigger);
const chapters=['top','consequences','discovery','breakthrough','demo','impact'];
const demoBatch=makeBatch(),storyReport=planBatch(demoBatch);
const bRows=demoBatch.rows.filter(t=>t.link==='B');
const matrixPath=matrix.B.map((row,y)=>[...row].map((cell,x)=>cell==='1'?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'').join('')).join('');
export function Code(){
 return <svg className="qr" viewBox="0 0 37 37" shapeRendering="crispEdges" role="img" aria-label="Shared directions QR, simulation only"><rect width="37" height="37" fill="white"/><path d={matrixPath} fill="#111717"/></svg>
}
export function Ticket({ticket,compact=false,fixed=false}){
 return <div className={'ticket'+(compact?' compact':'')}>
  <div className="ticket-head flex items-center justify-between"><span>Westbridge Exams</span><span>{ticket.id}</span></div>
  <div className="ticket-core"><div><span className="mono">Session</span><strong>{ticket.session}</strong><span className="zone-label"><i className={ticket.zone}/>{ticket.zone} zone</span></div>
  {fixed?<span className="fixedPin">FIXED<br/>PIN</span>:<Code/>}</div>
  <div className="ticket-foot flex justify-between items-center"><span>Directions only</span><span>{fixed?'STATIC':'LINK B'}</span></div>
 </div>
}
function WrongTurn(){
 return <div className="diagram flow"><div className="gridhead flex justify-between items-center"><span>Shared link B</span><span>{bRows.length} tickets</span></div>
 <div className="crowd" role="img" aria-label="20 morning tickets correctly routed east. 30 afternoon tickets incorrectly routed east.">{bRows.map((t,i)=><svg key={i} className={'person '+(t.goal==='North'?'fail':'good')} viewBox="0 0 24 36" aria-hidden="true" fill="currentColor"><circle cx="12" cy="5" r="4.4"/><path d="M8 11h8q5 0 5 6v8h-3V16h-1v18h-4V23h-2v11H7V16H6v9H3v-8q0-6 5-6"/></svg>)}</div>
 <div className="legend flex justify-between flex-wrap gap-3"><span><i/>20 correct</span><span className="miss"><i/>{storyReport.blanket.regressions} misdirected</span></div></div>
}
function Fork(){
 return <div className="diagram fork">
 <div className="mini-code"><Code/></div>
 <div className="question">Which session is on your ticket?</div>
 <svg aria-hidden="true" viewBox="0 0 448 100" preserveAspectRatio="none"><g fill="none" strokeWidth="3" stroke="#ffce38"><path className="branch" d="M224 0V20Q224 45 199 45H137Q112 45 112 70V100"/><path className="branch" d="M224 0V20Q224 45 249 45H311Q336 45 336 70V100"/></g></svg>
 <div className="routePair grid grid-cols-2">{storyReport.plans.B.choices.map(c=><div key={c.label}><span className="mono">{c.label}</span><strong>{c.gate} Gate</strong></div>)}</div>
 </div>
}
function Graphic({stage}){
 return <div className="art">{stage===1?<WrongTurn/>:stage===2?<div className="slips"><Ticket ticket={bRows[0]} compact/><Ticket ticket={bRows[20]} compact/></div>:<Fork/>}</div>
}
const scenes=[
 ['Consequences',<>A quick fix.<br/><em>30 wrong turns.</em></>,'At Westbridge, 50 exam tickets share one directions link. Moving that link to East Gate fixes 20 morning tickets and sends all 30 afternoon visitors to the wrong entrance.'],
 ['Discovery',<>Same code.<br/><em>Different plans.</em></>,'Both visitors could scan at 8 AM. Scan time tells us nothing about their assigned gate. WrongGate reads the printed fields and checks each slip against the approved list.'],
 ['Breakthrough',<>One question<br/><em>is enough.</em></>,'For these 50 tickets, the session separates every visitor correctly. WrongGate tests each answer against the full group. If the answers conflict, it holds the change for review.']
];
export function Story(){
 const [stage,setStage]=useState(1),[playing,setPlaying]=useState(-1);
 const timer=useRef(0);
 useEffect(()=>{
  const find=id=>document.getElementById(id);
  const head=find('mast'),btn=find('play'),menu=find('menu'),nav=head.querySelector('nav');
  const sections=chapters.map(find);
  let frame=0;
  function scan(){
   frame=0;let at=0;
   sections.forEach((el,i)=>{if(el.getBoundingClientRect().top<window.innerHeight*.5)at=i});
   if(window.scrollY+innerHeight>=document.documentElement.scrollHeight-4)at=5;
   setStage(Math.max(1,Math.min(3,at)));head.classList.toggle('solid',window.scrollY>55);
   const current=at<=1?'top':at<=3?'discovery':chapters[at];
   nav.querySelectorAll('a').forEach(a=>a.hash==='#'+current?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
  }
  const tick=()=>{if(!frame)frame=requestAnimationFrame(scan)};
  function close(){menu.setAttribute('aria-expanded','false');head.classList.remove('opened')}
  menu.onclick=()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));head.classList.toggle('opened',open)};
  head.onclick=e=>{if(e.target.closest('a'))close()};
  const stop=()=>setPlaying(-1);
  function onKey(e){if(e.key==='Escape'){stop();close()}if(['ArrowDown','ArrowUp','PageDown','PageUp','End','Home',' '].includes(e.key))stop()}
  function interrupt(e){if(!e.target.closest('#play,.tour'))stop();if(!head.contains(e.target))close()}
  btn.onclick=()=>setPlaying(1);
  const media=gsap.matchMedia();
  media.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)',()=>{gsap.to('#frame',{yPercent:10,scale:1.04,ease:'none',scrollTrigger:{trigger:'#top',start:'top top',end:'bottom top',scrub:true}})});
  media.add('(prefers-reduced-motion: no-preference)',()=>{
   gsap.from('.hero-copy > *',{opacity:0,y:16,duration:.52,stagger:.075,ease:'power2.out',clearProps:'transform,opacity'});
   gsap.utils.toArray('.sceneText').forEach(el=>gsap.fromTo(el,{opacity:.18,y:36},{opacity:1,y:0,ease:'none',scrollTrigger:{trigger:el,start:'top 97%',end:'top 68%',scrub:true}}));
  });
  window.addEventListener('scroll',tick,{passive:true});window.addEventListener('resize',tick);document.addEventListener('keydown',onKey);
  document.addEventListener('pointerdown',interrupt);window.addEventListener('wheel',stop,{passive:true});window.addEventListener('touchmove',stop,{passive:true});
  const start=sections.find(el=>'#'+el.id===location.hash);
  if(start&&window.scrollY===0)start.scrollIntoView({behavior:'instant'});
  scan();return ()=>{media.revert();cancelAnimationFrame(frame);window.removeEventListener('scroll',tick);window.removeEventListener('resize',tick);document.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',interrupt);window.removeEventListener('wheel',stop);window.removeEventListener('touchmove',stop)};
 },[]);
 useEffect(()=>{
  if(playing<0)return;
  const target=document.getElementById(chapters[playing]);
  if(!target)return;
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
  if(playing===4){setPlaying(-1);target.focus({preventScroll:true});return}
  timer.current=setTimeout(()=>setPlaying(prev=>prev===playing?prev+1:prev),6800);return ()=>clearTimeout(timer.current)
 },[playing]);
 useEffect(()=>{
  const media=gsap.matchMedia();
  media.add('(min-width: 861px) and (prefers-reduced-motion: no-preference)',()=>{
    const stageEl=document.querySelector('.stage');
    const tl=gsap.timeline();
    tl.from(stageEl.querySelector('.art'),{opacity:.15,y:18,duration:.42,ease:'power2.out'});
    if(stage===1)tl.from(stageEl.querySelectorAll('.person'),{opacity:0,scale:.6,transformOrigin:'50% 50%',duration:.32,stagger:.012},0);
    if(stage===2)tl.from(stageEl.querySelectorAll('.ticket'),{x:50,y:15,rotation:0,duration:.55,stagger:.13,ease:'power3.out'},0);
    if(stage===3)tl.fromTo(stageEl.querySelectorAll('.branch'),{strokeDasharray:230,strokeDashoffset:230},{strokeDashoffset:0,duration:.68},.12).from(stageEl.querySelectorAll('.routePair>div'),{opacity:0,y:-8,duration:.3},.65);
  });
  return ()=>media.revert();
 },[stage]);
 return <><div className="storyWrap">
 <div className="shell narrative">
 <div className="scenes">{scenes.map(([label,title,body],i)=>
 <section className="scene" id={chapters[i+1]} key={label} aria-label={label}><div className="sceneText">
 <p className="eyebrow"><span/>{label}</p><h2>{title}</h2><p className="narration">{body}</p>
 {i===2?<a href="#demo" className="textlink">Test a gate change</a>:null}</div>
 <div className="smallArt"><Graphic stage={i+1}/></div></section>)}</div>
 <aside className="stage" aria-hidden="true"><Graphic key={stage} stage={stage}/></aside>
 </div></div>
 {playing>0&&playing<4&&<div className="tour"><span>{scenes[playing-1][0]}</span><button onClick={()=>setPlaying(-1)}>Stop tour</button><button onClick={()=>setPlaying(playing+1)}>Next</button></div>}
 </>
}
