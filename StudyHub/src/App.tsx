import { useEffect, useMemo, useState } from 'react'
import {
  listFiles,
  uploadFile,
  getFileUrl,
  renameFile,
  deleteFile,
  type LibraryFile
} from './lib/fileStorage'
import {
  Activity, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Mail, LockKeyhole,
  Cloud, CloudOff, FileText, GraduationCap, LayoutDashboard, LogOut, Menu,
  MessageCircle, Moon, Plus, Search, Settings, Sparkles, StickyNote, Sun,
  Target, Trash2, Upload, X, CheckCircle2, Circle, Play, Pause, RotateCcw,
  Languages, ClipboardList, BarChart3
} from 'lucide-react'
import { format, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isSameMonth } from 'date-fns'
import { supabase, cloudEnabled } from './lib/supabase'
import { emptyData, loadLocal, saveLocal, pushCloud, pullCloud, type StudyData, type Word, type Task, type SchoolEvent, type Note } from './lib/storage'

type Page = 'Overview' | 'Vocabulary' | 'Calendar' | 'Homework' | 'Notes' | 'Study timer' | 'Files' | 'AI assistant' | 'Statistics'
const nav: { name: Page; icon: typeof LayoutDashboard; group: string }[] = [
  { name: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
  { name: 'Vocabulary', icon: Languages, group: 'Workspace' },
  { name: 'Calendar', icon: CalendarDays, group: 'Workspace' },
  { name: 'Homework', icon: ClipboardList, group: 'Workspace' },
  { name: 'Notes', icon: StickyNote, group: 'Workspace' },
  { name: 'Study timer', icon: Clock3, group: 'Tools' },
  { name: 'Files', icon: FileText, group: 'Tools' },
  { name: 'AI assistant', icon: Sparkles, group: 'Tools' },
  { name: 'Statistics', icon: BarChart3, group: 'Tools' },
]
const uid = () => crypto.randomUUID()
const today = () => format(new Date(), 'yyyy-MM-dd')

export default function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [data, setData] = useState<StudyData>(emptyData)
  const [authReady, setAuthReady] = useState(false)
  const [dataReady, setDataReady] = useState(false)
  const [dataOwnerId, setDataOwnerId] = useState<string | null>(null)
  const [dark, setDark] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [cloudStatus, setCloudStatus] = useState(cloudEnabled ? 'Cloud not connected' : 'Local mode')
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return }
    let alive = true
    supabase.auth.getSession().then(({ data: d, error }) => {
      if (!alive) return
      if (error) setCloudStatus('Authentication error')
      setUser(d.session?.user ?? null)
      setAuthReady(true)
    }).catch(() => { if (alive) { setCloudStatus('Authentication error'); setAuthReady(true) } })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setUser(session?.user ?? null)
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    if (!authReady) return
    if (!user || !supabase) {
      setData(emptyData)
      setDataReady(false)
      setDataOwnerId(null)
      setCloudStatus('Signed out')
      return
    }
    let alive = true
    setDataReady(false)
    setDataOwnerId(null)
    setData(emptyData)
    setCloudStatus('Loading your private data…')
    pullCloud(user.id).then(async remote => {
      if (!alive) return
      const initial = remote ?? loadLocal(user.id)
      setData(initial)
      setDataOwnerId(user.id)
      setDataReady(true)
      setCloudStatus(remote ? 'Cloud connected' : 'New cloud account')
      if (!remote) {
        try { await pushCloud(user.id, initial); if (alive) setCloudStatus('Cloud connected') }
        catch { if (alive) setCloudStatus('Cloud sync error') }
      }
    }).catch(() => { if (alive) { setCloudStatus('Could not load your data'); setDataReady(false) } })
    return () => { alive = false }
  }, [authReady, user?.id])
  useEffect(() => { if (user && dataReady && dataOwnerId === user.id) saveLocal(user.id, data) }, [data, dataReady, dataOwnerId, user?.id])
  const update = (patch: Partial<StudyData>) => setData(prev => ({ ...prev, ...patch }))
  const sync = async () => {
    if (!user || !dataReady) { setCloudStatus('Your account data is not ready yet'); return }
    try { setCloudStatus('Syncing…'); await pushCloud(user.id, data); setCloudStatus('All changes synced') }
    catch (e: any) { setCloudStatus(e.message || 'Sync failed') }
  }
  useEffect(() => {
    if (!user || !supabase || !dataReady) return
    const t = setTimeout(() => { pushCloud(user.id, data).then(() => setCloudStatus('All changes synced')).catch(() => setCloudStatus('Sync error')) }, 1600)
    return () => clearTimeout(t)
  }, [data, user, dataReady, dataOwnerId])

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setData(emptyData)
    setDataReady(false)
    setDataOwnerId(null)
    setUser(null)
  }

  if (!authReady) return <AccessScreen title="Starting StudyHub" description="Checking your secure sign-in session…" loading />
  if (!cloudEnabled) return <AccessScreen title="StudyHub is not configured" description="The site is locked until the administrator configures the Supabase URL and public anon key in the deployment environment." />
  if (!user) return <LoginScreen />
  if (!dataReady || dataOwnerId !== user.id) return <AccessScreen title="Loading your workspace" description="Your private school data is being loaded securely." loading />

  return <div className={dark ? 'app dark' : 'app light'}>
    <aside className={`sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><div><b>StudyHub</b><small>YOUR LEARNING SPACE</small></div><button className="icon-btn mobile-close" onClick={() => setSidebarOpen(false)}><X/></button></div>
      <div className="profile-card"><div className="avatar">S</div><div><b>{user?.email?.split('@')[0] || 'Student workspace'}</b><small>{user ? 'Cloud account' : 'Personal workspace'}</small></div><span className="online-dot"/></div>
      {['Workspace', 'Tools'].map(group => <div className="nav-group" key={group}><div className="nav-label">{group}</div>{nav.filter(n => n.group === group).map(item => <button key={item.name} className={`nav-item ${page === item.name ? 'active' : ''}`} onClick={() => { setPage(item.name); setSidebarOpen(false) }}><item.icon size={18}/><span>{item.name}</span>{item.name === 'Homework' && data.tasks.some(t => !t.done) && <em>{data.tasks.filter(t => !t.done).length}</em>}</button>)}</div>)}
      <div className="sidebar-bottom"><div className="cloud-state"><span className={`cloud-dot ${user ? 'good' : ''}`}/><span>{cloudStatus}</span></div><button className="nav-item" onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}<span>{dark ? 'Light appearance' : 'Dark appearance'}</span></button><button className="nav-item" onClick={sync}><Cloud size={18}/><span>Sync now</span></button>{cloudEnabled && <button className="nav-item" onClick={signOut}><LogOut size={18}/><span>Sign out</span></button>}<div className="version">STUDYHUB · VERSION 0.1.0</div></div>
    </aside>
    {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)}/>}
    <main className="main">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setSidebarOpen(true)}><Menu/></button><div className="breadcrumbs">Workspace <ChevronRight size={14}/> <b>{page}</b></div><div className="top-actions"><div className="searchbox"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search StudyHub…"/></div><span className="today-chip">{format(new Date(), 'EEE, MMM d')}</span><button className="avatar small-avatar" title="Account" onClick={() => setPage('Overview')}>{user?.email?.[0]?.toUpperCase() || 'S'}</button></div></header>
      <div className="content">
        {page === 'Overview' && <Dashboard data={data} setPage={setPage}/>}
        {page === 'Vocabulary' && <Vocabulary data={data} update={update}/>}
        {page === 'Calendar' && <CalendarPage data={data} update={update}/>}
        {page === 'Homework' && <Homework data={data} update={update}/>}
        {page === 'Notes' && <Notes data={data} update={update}/>}
        {page === 'Study timer' && <Timer onComplete={minutes => update({ sessions: [...data.sessions, { id: uid(), date: today(), minutes }] })}/>}
        {page === 'Files' && <FilesPage userId={user.id}/>}
        {page === 'AI assistant' && <Assistant/>}
        {page === 'Statistics' && <Statistics data={data}/>}
        <footer>Made for focused learning <span>·</span> StudyHub</footer>
      </div>
    </main>
  </div>
}


function AccessScreen({title,description,loading=false}:{title:string;description:string;loading?:boolean}) {
  return <div className="access-screen"><section className="access-card panel"><div className="brand-mark access-mark"><BookOpen size={22}/></div><div className="eyebrow">PRIVATE SCHOOL WORKSPACE</div><h1>{title}</h1><p>{description}</p>{loading&&<div className="access-loading"><span className="spinner"/> Please wait…</div>}</section></div>
}

function LoginScreen() {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!supabase)return;setBusy(true);setMessage('');try{const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error)throw error}catch(err:any){setMessage(err.message==='Invalid login credentials'?'Email or password is incorrect.':err.message||'Sign-in failed.')}finally{setBusy(false)}}
  return <div className="access-screen"><section className="access-card panel"><div className="brand-mark access-mark"><BookOpen size={22}/></div><div className="eyebrow">PRIVATE SCHOOL WORKSPACE</div><h1>Welcome to StudyHub</h1><p>Sign in with an account provided by the StudyHub administrator.</p><form className="form-stack access-form" onSubmit={submit}><label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required/></label><button className="primary-btn full-btn" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form>{message&&<div className="auth-message">{message}</div>}<div className="access-private"><LockKeyhole size={14}/> Registration is closed. Only the administrator can create accounts.</div></section></div>
}

function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>
}
function Dashboard({ data, setPage }: { data: StudyData; setPage: (p: Page) => void }) {
  const pending = data.tasks.filter(t => !t.done)
  const dueWords = data.words.filter(w => !w.due || w.due <= today())
  const upcoming = [...data.events].filter(e => e.date >= today()).sort((a,b) => a.date.localeCompare(b.date)).slice(0,4)
  return <>
    <PageHeading eyebrow="SATURDAY · YOUR PERSONAL WORKSPACE" title="Good to see you." subtitle="A little progress every day adds up. Here's your learning overview." action={<button className="primary-btn" onClick={() => setPage('Homework')}><Plus size={17}/> Add a task</button>}/>
    <div className="welcome-banner"><div className="banner-copy"><span className="banner-tag"><Sparkles size={13}/> YOUR SPACE TO GROW</span><h2>Make today<br/><i>count.</i></h2><p>Stay organized, learn consistently, and keep moving forward.</p><button className="banner-btn" onClick={() => setPage('Vocabulary')}>Start learning <ChevronRight size={16}/></button></div><div className="banner-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="book-illustration"><BookOpen size={74}/><Sparkles className="sparkle s1"/><Sparkles className="sparkle s2"/></div><div className="float-note note-one"><Target size={15}/> Keep going!</div><div className="float-note note-two"><CheckCircle2 size={15}/> One step closer</div></div></div>
    <div className="section-title"><div><h2>Your progress</h2><p>A snapshot of your activity</p></div></div>
    <div className="stats-grid">
      <StatCard icon={<Languages/>} label="Vocabulary" value={String(data.words.length)} detail={`${dueWords.length} ready to review`} color="purple"/>
      <StatCard icon={<ClipboardList/>} label="Open tasks" value={String(pending.length)} detail={`${data.tasks.filter(t=>t.done).length} completed`} color="blue"/>
      <StatCard icon={<CalendarDays/>} label="Upcoming events" value={String(upcoming.length)} detail="On your calendar" color="orange"/>
      <StatCard icon={<Clock3/>} label="Study time" value={`${data.sessions.filter(s=>s.date===today()).reduce((a,s)=>a+s.minutes,0)}m`} detail="Today's focus time" color="green"/>
    </div>
    <div className="dashboard-columns"><section className="panel"><div className="panel-head"><div><h3>Tasks to focus on</h3><p>Your next steps</p></div><button className="text-btn" onClick={()=>setPage('Homework')}>View all <ChevronRight size={15}/></button></div>{pending.slice(0,4).length ? pending.slice(0,4).map(t=><div className="mini-row" key={t.id}><Circle size={17}/><div><b>{t.title}</b><small>{t.subject || 'General'} · {t.due || 'No deadline'}</small></div><span className={`priority ${t.priority.toLowerCase()}`}>{t.priority}</span></div>) : <Empty text="No pending tasks. Enjoy the breathing room!"/>}</section><section className="panel"><div className="panel-head"><div><h3>Coming up</h3><p>Your next calendar events</p></div><button className="text-btn" onClick={()=>setPage('Calendar')}>Calendar <ChevronRight size={15}/></button></div>{upcoming.length ? upcoming.map(e=><div className="event-row" key={e.id}><div className="date-tile"><b>{format(new Date(e.date+'T12:00:00'),'dd')}</b><small>{format(new Date(e.date+'T12:00:00'),'MMM')}</small></div><div><b>{e.title}</b><small>{e.time || 'All day'} · {e.kind}</small></div></div>) : <Empty text="No events planned yet."/>}</section></div>
  </>
}
function StatCard({icon,label,value,detail,color}:{icon:React.ReactNode;label:string;value:string;detail:string;color:string}) { return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div> }
function Empty({text}:{text:string}) { return <div className="empty-state">{text}</div> }

function Vocabulary({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const [term,setTerm]=useState(''),[meaning,setMeaning]=useState(''),[subject,setSubject]=useState('English'),[index,setIndex]=useState(0),[revealed,setRevealed]=useState(false),[filter,setFilter]=useState('')
  const words=data.words.filter(w=>!filter||w.subject.toLowerCase().includes(filter.toLowerCase()))
  const word=words[index % Math.max(words.length,1)]
  const add=()=>{if(!term.trim()||!meaning.trim())return;update({words:[...data.words,{id:uid(),term:term.trim(),meaning:meaning.trim(),subject,box:0,due:today(),createdAt:today()}]});setTerm('');setMeaning('')}
  const rate=(known:boolean)=>{if(!word)return;update({words:data.words.map(w=>w.id===word.id?{...w,box:known?Math.min(5,w.box+1):0,due:format(addDays(new Date(),known?Math.min(14,Math.pow(2,w.box+1)):0),'yyyy-MM-dd')}:w)});setRevealed(false);setIndex(i=>(i+1)%Math.max(words.length,1))}
  return <><PageHeading eyebrow="BUILD YOUR KNOWLEDGE" title="Vocabulary trainer" subtitle="Collect words, practice active recall, and make them stick."/><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>Practice deck</h3><p>{words.length} words · {words.filter(w=>w.due<=today()).length} due for review</p></div><select className="small-select" value={filter} onChange={e=>{setFilter(e.target.value);setIndex(0)}}><option value="">All subjects</option>{[...new Set(data.words.map(w=>w.subject))].map(s=><option key={s}>{s}</option>)}</select></div>{word?<><div className="flashcard"><div className="card-kicker">{word.subject} · LEVEL {word.box+1}</div><div className="card-word">{revealed?word.meaning:word.term}</div><div className="card-hint">{revealed?'Meaning':'Try to remember the meaning'}</div><button className="primary-btn" onClick={()=>setRevealed(!revealed)}>{revealed?'Show word':'Reveal answer'}</button></div>{revealed&&<div className="rate-row"><button className="secondary-btn" onClick={()=>rate(false)}>Need practice</button><button className="success-btn" onClick={()=>rate(true)}><Check size={16}/> I knew it</button></div>}<div className="deck-controls"><button className="icon-btn" onClick={()=>{setIndex(i=>(i-1+words.length)%words.length);setRevealed(false)}}><ChevronLeft/></button><span>{index+1} / {words.length}</span><button className="icon-btn" onClick={()=>{setIndex(i=>(i+1)%words.length);setRevealed(false)}}><ChevronRight/></button></div></>:<Empty text="Add your first word to start practicing."/>}</section><section className="panel"><div className="panel-head"><div><h3>Add vocabulary</h3><p>Create your own study cards</p></div><span className="soft-icon"><Plus/></span></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>Word or phrase<input value={term} onChange={e=>setTerm(e.target.value)} placeholder="e.g. perseverance" required/></label><label>Meaning / translation<textarea value={meaning} onChange={e=>setMeaning(e.target.value)} placeholder="Write the definition or translation…" required rows={3}/></label><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="English"/></label><button className="primary-btn full-btn"><Plus size={16}/> Add to vocabulary</button></form><div className="list-divider"/><h3 className="subheading">Your words</h3>{data.words.slice(-5).reverse().map(w=><div className="word-row" key={w.id}><div><b>{w.term}</b><small>{w.meaning}</small></div><button className="icon-btn danger" onClick={()=>update({words:data.words.filter(x=>x.id!==w.id)})}><Trash2 size={16}/></button></div>)}</section></div></>
}

function CalendarPage({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const [month,setMonth]=useState(new Date()),[title,setTitle]=useState(''),[date,setDate]=useState(today()),[time,setTime]=useState('09:00'),[kind,setKind]=useState('Study')
  const days=eachDayOfInterval({start:startOfMonth(month),end:endOfMonth(month)})
  const add=()=>{if(!title.trim())return;update({events:[...data.events,{id:uid(),title,date,time,kind}]});setTitle('')}
  return <><PageHeading eyebrow="PLAN AHEAD" title="Calendar" subtitle="Keep lessons, exams, deadlines and plans in one place."/><div className="calendar-layout"><section className="panel calendar-panel"><div className="calendar-toolbar"><button className="icon-btn" onClick={()=>setMonth(addDays(startOfMonth(month),-1))}><ChevronLeft/></button><h2>{format(month,'MMMM yyyy')}</h2><button className="icon-btn" onClick={()=>setMonth(addDays(endOfMonth(month),1))}><ChevronRight/></button><button className="text-btn today-btn" onClick={()=>setMonth(new Date())}>Today</button></div><div className="calendar-grid">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div className="weekday" key={d}>{d}</div>)}{Array.from({length:(startOfMonth(month).getDay()+6)%7},(_,i)=><div key={'blank'+i}/ >)}{days.map(day=>{const key=format(day,'yyyy-MM-dd'),ev=data.events.filter(e=>e.date===key);return <button key={key} className={`calendar-day ${isSameDay(day,new Date())?'is-today':''} ${!isSameMonth(day,month)?'muted':''}`} onClick={()=>setDate(key)}><span>{format(day,'d')}</span>{ev.slice(0,2).map(e=><i key={e.id}>{e.title}</i>)}</button>})}</div></section><section className="panel"><div className="panel-head"><div><h3>Add an event</h3><p>Put something on your calendar</p></div><CalendarDays className="muted-icon"/></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>Event title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Biology test" required/></label><label>Date<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label>Time<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label><label>Type<select value={kind} onChange={e=>setKind(e.target.value)}><option>Study</option><option>Exam</option><option>Lesson</option><option>Personal</option></select></label><button className="primary-btn full-btn"><Plus size={16}/> Add event</button></form><div className="list-divider"/><h3 className="subheading">Selected day · {format(new Date(date+'T12:00:00'),'MMM d')}</h3>{data.events.filter(e=>e.date===date).map(e=><div className="word-row" key={e.id}><div><b>{e.title}</b><small>{e.time} · {e.kind}</small></div><button className="icon-btn danger" onClick={()=>update({events:data.events.filter(x=>x.id!==e.id)})}><Trash2 size={16}/></button></div>)}</section></div></>
}

function Homework({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
 const [title,setTitle]=useState(''),[subject,setSubject]=useState(''),[due,setDue]=useState(today()),[priority,setPriority]=useState('Medium')
 const add=()=>{if(!title.trim())return;update({tasks:[...data.tasks,{id:uid(),title,subject,due,priority,done:false}]});setTitle('')}
 const tasks=[...data.tasks].sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due))
 return <><PageHeading eyebrow="STAY ON TRACK" title="Homework" subtitle="Break schoolwork into manageable next steps." action={<span className="count-pill">{data.tasks.filter(t=>!t.done).length} open tasks</span>}/><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>Your assignments</h3><p>Check things off as you finish</p></div></div>{tasks.length?tasks.map(t=><div className={`task-row ${t.done?'completed':''}`} key={t.id}><button className="check-button" onClick={()=>update({tasks:data.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)})}>{t.done?<CheckCircle2/>:<Circle/>}</button><div className="task-main"><b>{t.title}</b><small>{t.subject||'General'} · Due {t.due||'not set'}</small></div><span className={`priority ${t.priority.toLowerCase()}`}>{t.priority}</span><button className="icon-btn danger" onClick={()=>update({tasks:data.tasks.filter(x=>x.id!==t.id)})}><Trash2 size={16}/></button></div>):<Empty text="No assignments yet. Add one to get started."/>}</section><section className="panel"><div className="panel-head"><div><h3>New assignment</h3><p>Capture it before you forget</p></div><ClipboardList className="muted-icon"/></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>What do you need to do?<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Finish maths worksheet" required/></label><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Mathematics"/></label><label>Due date<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option>Low</option><option>Medium</option><option>High</option></select></label><button className="primary-btn full-btn"><Plus size={16}/> Add assignment</button></form></section></div></>
}

function Notes({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
 const [selected,setSelected]=useState<string|null>(null),[title,setTitle]=useState(''),[body,setBody]=useState(''),[subject,setSubject]=useState('')
 const active=data.notes.find(n=>n.id===selected)
 const create=()=>{const n:Note={id:uid(),title:'Untitled note',body:'',subject:'',updatedAt:new Date().toISOString()};update({notes:[n,...data.notes]});setSelected(n.id);setTitle(n.title);setBody('');setSubject('')}
 const save=()=>{if(!active)return;update({notes:data.notes.map(n=>n.id===active.id?{...n,title:title||'Untitled note',body,subject,updatedAt:new Date().toISOString()}:n)})}
 useEffect(()=>{if(active){setTitle(active.title);setBody(active.body);setSubject(active.subject)}},[selected])
 return <><PageHeading eyebrow="COLLECT YOUR THOUGHTS" title="Notes" subtitle="A simple place for class notes, ideas and explanations." action={<button className="primary-btn" onClick={create}><Plus size={16}/> New note</button>}/><div className="notes-layout"><section className="panel note-list">{data.notes.map(n=><button className={`note-item ${selected===n.id?'selected':''}`} key={n.id} onClick={()=>setSelected(n.id)}><b>{n.title}</b><small>{n.subject||'No subject'} · {format(new Date(n.updatedAt),'MMM d')}</small><p>{n.body.slice(0,75)||'No content yet'}</p></button>)}{!data.notes.length&&<Empty text="Your notes will appear here."/>}</section><section className="panel editor-panel">{active?<><input className="note-title-input" value={title} onChange={e=>setTitle(e.target.value)} onBlur={save}/><input className="subject-input" value={subject} onChange={e=>setSubject(e.target.value)} onBlur={save} placeholder="Subject / class"/><textarea className="note-editor" value={body} onChange={e=>setBody(e.target.value)} onBlur={save} placeholder="Start writing your notes…"/><div className="editor-footer"><span>Autosaves when you leave a field</span><button className="icon-btn danger" onClick={()=>{update({notes:data.notes.filter(n=>n.id!==active.id)});setSelected(null)}}><Trash2 size={16}/></button></div></>:<Empty text="Select a note or create a new one."/>}</section></div></>
}

function Timer({onComplete}:{onComplete:(m:number)=>void}) {
 const [minutes,setMinutes]=useState(25),[remaining,setRemaining]=useState(1500),[running,setRunning]=useState(false),[done,setDone]=useState(false)
 useEffect(()=>{if(!running)return;const id=window.setInterval(()=>setRemaining(v=>{if(v<=1){window.clearInterval(id);setRunning(false);setDone(true);onComplete(minutes);return 0}return v-1}),1000);return()=>window.clearInterval(id)},[running])
 const reset=(m=minutes)=>{setRunning(false);setDone(false);setMinutes(m);setRemaining(m*60)}
 const pct=1-remaining/(minutes*60)
 return <><PageHeading eyebrow="FOCUS ON ONE THING" title="Study timer" subtitle="Give one task your full attention. Take breaks, then repeat."/><div className="timer-wrap"><div className="timer-card"><div className="timer-label"><span className="live-dot"/> {running?'FOCUS SESSION IN PROGRESS':'READY WHEN YOU ARE'}</div><div className="timer-ring" style={{'--progress':`${pct*100}%`} as React.CSSProperties}><div><strong>{String(Math.floor(remaining/60)).padStart(2,'0')}:{String(remaining%60).padStart(2,'0')}</strong><small>{done?'Session complete':running?'Stay focused':'Minutes of focus'}</small></div></div><div className="timer-presets">{[15,25,45,60].map(m=><button className={minutes===m?'selected':''} key={m} onClick={()=>reset(m)}>{m} min</button>)}</div><div className="timer-controls"><button className="primary-btn" onClick={()=>{setDone(false);setRunning(!running)}}>{running?<Pause size={18}/>:<Play size={18}/>} {running?'Pause':'Start focus'}</button><button className="secondary-btn" onClick={()=>reset()}><RotateCcw size={17}/> Reset</button></div>{done&&<div className="success-message"><CheckCircle2 size={17}/> Great work! Your session was added to statistics.</div>}</div><div className="timer-tip"><Sparkles size={19}/><div><b>A small focus ritual</b><p>Choose one task, silence distractions, and start the timer. You don't need to finish everything — just begin.</p></div></div></div></>
}


function FilesPage({ userId }: { userId: string }) {
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState('All')
  const [newFolder, setNewFolder] = useState('General')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const refresh = async () => {
    try {
      setFiles(await listFiles())
    } catch (e: any) {
      setMessage(e.message || 'Could not load files.')
    }
  }

  useEffect(() => {
    refresh()
  }, [userId])

  const folders = ['All', ...new Set(files.map(f => f.folder))]

  const filtered = files.filter(f =>
    (folder === 'All' || f.folder === folder) &&
    f.name.toLowerCase().includes(search.toLowerCase())
  )

  const add = async (list: FileList | null) => {
    if (!list?.length) return

    setBusy(true)
    setMessage('Uploading files...')

    try {
      for (const file of Array.from(list)) {
        await uploadFile(userId, file, newFolder)
      }

      await refresh()
      setMessage('Files uploaded successfully.')
    } catch (e: any) {
      setMessage(e.message || 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  const open = async (file: LibraryFile) => {
    try {
      const url = await getFileUrl(file.storage_path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e: any) {
      setMessage(e.message || 'Could not open file.')
    }
  }

  const rename = async (file: LibraryFile) => {
    const name = window.prompt('New file name:', file.name)
    if (!name?.trim()) return

    const newFolder = window.prompt('Folder:', file.folder)
    if (newFolder === null) return

    try {
      await renameFile(file.id, name.trim(), newFolder.trim() || 'General')
      await refresh()
      setMessage('File updated.')
    } catch (e: any) {
      setMessage(e.message || 'Could not rename file.')
    }
  }

  const remove = async (file: LibraryFile) => {
    if (!window.confirm(`Delete "${file.name}"?`)) return

    try {
      await deleteFile(file)
      await refresh()
      setMessage('File deleted.')
    } catch (e: any) {
      setMessage(e.message || 'Could not delete file.')
    }
  }

  const formatSize = (bytes: number) =>
    bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(0)} KB`
      : `${(bytes / 1024 / 1024).toFixed(2)} MB`

  return <>
    <PageHeading
      eyebrow="YOUR STUDY MATERIALS"
      title="File Library"
      subtitle="Store, organize and access your files from every device."
      action={
        <label className="primary-btn upload-label">
          <Upload size={16}/> Upload files
          <input
            type="file"
            multiple
            onChange={e => {
              add(e.target.files)
              e.target.value = ''
            }}
            disabled={busy}
          />
        </label>
      }
    />

    <section className="panel" style={{ padding: 20, marginBottom: 20 }}>
      <div className="form-stack">
        <label>Search your library
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search filenames..."
          />
        </label>

        <label>Upload destination
          <input
            value={newFolder}
            onChange={e => setNewFolder(e.target.value)}
            placeholder="e.g. Mathematics"
          />
        </label>
      </div>

      <div className="file-actions" style={{ marginTop: 16 }}>
        {folders.map(f =>
          <button
            key={f}
            className={folder === f ? 'primary-btn' : 'secondary-btn'}
            onClick={() => setFolder(f)}
          >
            {f}
          </button>
        )}
      </div>

      {message && <p role="status">{message}</p>}
      {busy && <p>Uploading...</p>}
    </section>

    <div className="file-grid">
      {filtered.map(file =>
        <div className="file-card" key={file.id}>
          <div className="file-icon">
            <FileText size={25}/>
          </div>

          <b>{file.name}</b>
          <small>{formatSize(file.size_bytes)} · {file.folder}</small>
          <small>{new Date(file.created_at).toLocaleDateString()}</small>

          <div className="file-actions">
            <button className="secondary-btn" onClick={() => open(file)}>
              Open
            </button>
            <button className="icon-btn" onClick={() => rename(file)}>
              Rename
            </button>
            <button className="icon-btn danger" onClick={() => remove(file)}>
              <Trash2 size={15}/>
            </button>
          </div>
        </div>
      )}

      {!filtered.length &&
        <div className="upload-empty">
          <Upload size={28}/>
          <b>No files found</b>
          <span>Upload a file or try another search.</span>
        </div>
      }
    </div>
  </>
}


function Assistant() {
 const [messages,setMessages]=useState<{role:string;content:string}[]>([{role:'assistant',content:'Hi! I’m your StudyHub study assistant. I can help explain topics, make study plans, or quiz you. Connect a secure AI backend to enable generated answers.'}])
 const [input,setInput]=useState(''),[busy,setBusy]=useState(false)
 const send=async()=>{if(!input.trim()||busy)return;const q=input.trim();setInput('');setMessages(m=>[...m,{role:'user',content:q}]);const endpoint=import.meta.env.VITE_AI_ENDPOINT as string|undefined;if(!endpoint){setMessages(m=>[...m,{role:'assistant',content:'The AI connection is not configured yet. Add VITE_AI_ENDPOINT pointing to your own server-side AI proxy. Keep provider API keys on the server — never in this frontend.'}]);return}setBusy(true);try{const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:q})});if(!res.ok)throw new Error('Request failed');const result=await res.json();setMessages(m=>[...m,{role:'assistant',content:result.reply||result.message||'No response text returned.'}])}catch{setMessages(m=>[...m,{role:'assistant',content:'I could not reach the AI service. Check your server endpoint and try again.'}])}finally{setBusy(false)}}
 return <><PageHeading eyebrow="LEARN WITH A LITTLE HELP" title="AI study assistant" subtitle="Ask questions, get explanations and plan your learning."/><div className="chat-panel panel"><div className="chat-top"><div className="assistant-avatar"><Sparkles/></div><div><b>StudyHub assistant</b><small><span className="live-dot"/> Study support</small></div><span className="beta-tag">BETA</span></div><div className="chat-messages">{messages.map((m,i)=><div className={`chat-message ${m.role}`} key={i}><div className="message-avatar">{m.role==='assistant'?<Sparkles size={15}/>: 'S'}</div><div className="message-bubble">{m.content}</div></div>)}{busy&&<div className="typing">Thinking…</div>}</div><div className="chat-suggestions">{['Explain a difficult topic','Make me a study plan','Quiz me on biology'].map(s=><button key={s} onClick={()=>setInput(s)}>{s}</button>)}</div><form className="chat-input" onSubmit={e=>{e.preventDefault();send()}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask your study assistant…" /><button className="primary-btn" disabled={busy}><MessageCircle size={17}/> Send</button></form></div></>
}

function Statistics({data}:{data:StudyData}) {
 const total=data.sessions.reduce((a,s)=>a+s.minutes,0),completed=data.tasks.filter(t=>t.done).length,rate=data.tasks.length?Math.round(completed/data.tasks.length*100):0
 const days=Array.from({length:7},(_,i)=>{const d=format(addDays(new Date(),i-6),'yyyy-MM-dd');return {day:format(addDays(new Date(),i-6),'EEE'),mins:data.sessions.filter(s=>s.date===d).reduce((a,s)=>a+s.minutes,0)}})
 const max=Math.max(60,...days.map(d=>d.mins))
 return <><PageHeading eyebrow="SEE YOUR MOMENTUM" title="Your statistics" subtitle="Progress isn't always loud. Here's what you've been building."/><div className="stats-grid"><StatCard icon={<Clock3/>} label="Total study time" value={`${Math.floor(total/60)}h ${total%60}m`} detail="Recorded focus sessions" color="purple"/><StatCard icon={<Languages/>} label="Vocabulary" value={String(data.words.length)} detail="Words in your collection" color="blue"/><StatCard icon={<CheckCircle2/>} label="Tasks completed" value={String(completed)} detail={`${rate}% completion rate`} color="green"/><StatCard icon={<CalendarDays/>} label="Events planned" value={String(data.events.length)} detail="Across your calendar" color="orange"/></div><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>Study activity</h3><p>Minutes focused · last 7 days</p></div><Activity className="muted-icon"/></div><div className="bar-chart">{days.map(d=><div className="bar-column" key={d.day}><span>{d.mins||''}</span><div className="bar-track"><i style={{height:`${Math.max(3,d.mins/max*100)}%`}}/></div><small>{d.day}</small></div>)}</div></section><section className="panel"><div className="panel-head"><div><h3>Task completion</h3><p>Keep chipping away</p></div><Target className="muted-icon"/></div><div className="completion-ring" style={{'--progress':`${rate*3.6}deg`} as React.CSSProperties}><div><b>{rate}%</b><small>Completed</small></div></div><div className="completion-legend"><span><i className="legend-done"/> {completed} completed</span><span><i className="legend-open"/> {data.tasks.length-completed} remaining</span></div></section></div></>
}
