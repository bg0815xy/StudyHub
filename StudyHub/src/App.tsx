import { createContext, Fragment, useContext, useEffect, useMemo, useState } from 'react'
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
  Languages, ClipboardList, BarChart3, Folder, FolderPlus, Grid2X2, List as ListIcon,
  File as GenericFile, FileImage, FileSpreadsheet, FileArchive, FileVideo, FileAudio,
  ArrowUpDown, MoreHorizontal
} from 'lucide-react'
import { format, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isSameMonth } from 'date-fns'
import { supabase, cloudEnabled } from './lib/supabase'
import { emptyData, loadLocal, saveLocal, pushCloud, pullCloud, type StudyData, type Word, type Task, type SchoolEvent, type Note, type TimetableLesson } from './lib/storage'

type Page = 'Overview' | 'Vocabulary' | 'Calendar' | 'Homework' | 'Notes' | 'Timetable' | 'Study timer' | 'Files' | 'AI assistant' | 'Statistics'
const nav: { name: Page; icon: typeof LayoutDashboard; group: string }[] = [
  { name: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
  { name: 'Vocabulary', icon: Languages, group: 'Workspace' },
  { name: 'Calendar', icon: CalendarDays, group: 'Workspace' },
  { name: 'Homework', icon: ClipboardList, group: 'Workspace' },
  { name: 'Notes', icon: StickyNote, group: 'Workspace' },
  { name: 'Timetable', icon: CalendarDays, group: 'Workspace' },
  { name: 'Study timer', icon: Clock3, group: 'Tools' },
  { name: 'Files', icon: FileText, group: 'Tools' },
  { name: 'AI assistant', icon: Sparkles, group: 'Tools' },
  { name: 'Statistics', icon: BarChart3, group: 'Tools' },
]
const LanguageContext = createContext<'en' | 'de'>('en')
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
  const [language, setLanguage] = useState<'en' | 'de'>(() => {
    try { return localStorage.getItem('studyhub-language') === 'de' ? 'de' : 'en' } catch { return 'en' }
  })
  const setAppLanguage = (value: 'en' | 'de') => {
    setLanguage(value)
    try { localStorage.setItem('studyhub-language', value) } catch { /* storage may be unavailable */ }
  }
  const tr = (en: string, de: string) => language === 'de' ? de : en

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

  return <LanguageContext.Provider value={language}><div className={dark ? 'app dark' : 'app light'}>
    <aside className={`sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><div><b>StudyHub</b><small>YOUR LEARNING SPACE</small></div><button className="icon-btn mobile-close" onClick={() => setSidebarOpen(false)}><X/></button></div>
      <div className="profile-card"><div className="avatar">S</div><div><b>{user?.email?.split('@')[0] || 'Student workspace'}</b><small>{user ? 'Cloud account' : 'Personal workspace'}</small></div><span className="online-dot"/></div>
      {['Workspace', 'Tools'].map(group => <div className="nav-group" key={group}><div className="nav-label">{tr(group, group === 'Workspace' ? 'Arbeitsbereich' : 'Werkzeuge')}</div>{nav.filter(n => n.group === group).map(item => <button key={item.name} className={`nav-item ${page === item.name ? 'active' : ''}`} onClick={() => { setPage(item.name); setSidebarOpen(false) }}><item.icon size={18}/><span>{language === 'de' ? ({Overview:'Übersicht',Vocabulary:'Vokabeln',Calendar:'Kalender',Homework:'Hausaufgaben',Notes:'Notizen',Timetable:'Stundenplan','Study timer':'Lerntimer',Files:'Dateien','AI assistant':'KI-Assistent',Statistics:'Statistiken'} as Record<string,string>)[item.name] : item.name}</span>{item.name === 'Homework' && data.tasks.some(t => !t.done) && <em>{data.tasks.filter(t => !t.done).length}</em>}</button>)}</div>)}
      <div className="sidebar-bottom"><div className="cloud-state"><span className={`cloud-dot ${user ? 'good' : ''}`}/><span>{cloudStatus}</span></div><button className="nav-item" onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}<span>{dark ? tr('Light appearance','Helles Design') : tr('Dark appearance','Dunkles Design')}</span></button><button className="nav-item" onClick={sync}><Cloud size={18}/><span>{tr('Sync now','Jetzt synchronisieren')}</span></button>{cloudEnabled && <button className="nav-item" onClick={signOut}><LogOut size={18}/><span>{tr('Sign out','Abmelden')}</span></button>}<div className="version">STUDYHUB · VERSION 0.1.0</div></div>
    </aside>
    {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)}/>}
    <main className="main">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setSidebarOpen(true)}><Menu/></button><div className="breadcrumbs">{tr('Workspace','Arbeitsbereich')} <ChevronRight size={14}/> <b>{language === 'de' ? ({Overview:'Übersicht',Vocabulary:'Vokabeln',Calendar:'Kalender',Homework:'Hausaufgaben',Notes:'Notizen',Timetable:'Stundenplan','Study timer':'Lerntimer',Files:'Dateien','AI assistant':'KI-Assistent',Statistics:'Statistiken'} as Record<string,string>)[page] : page}</b></div><div className="top-actions"><select aria-label="Language" className="language-select" value={language} onChange={e => setAppLanguage(e.target.value as 'en' | 'de')}><option value="en">🇬🇧 English</option><option value="de">🇩🇪 Deutsch</option></select><div className="searchbox"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder={tr('Search StudyHub…','StudyHub durchsuchen…')}/></div><span className="today-chip">{format(new Date(), 'EEE, MMM d')}</span><button className="avatar small-avatar" title="Account" onClick={() => setPage('Overview')}>{user?.email?.[0]?.toUpperCase() || 'S'}</button></div></header>
      <div className="content">
        {page === 'Overview' && <Dashboard data={data} setPage={setPage}/>}
        {page === 'Vocabulary' && <Vocabulary data={data} update={update}/>}
        {page === 'Calendar' && <CalendarPage data={data} update={update}/>}
        {page === 'Homework' && <Homework data={data} update={update}/>}
        {page === 'Notes' && <Notes data={data} update={update}/>}
        {page === 'Study timer' && <Timer onComplete={minutes => update({ sessions: [...data.sessions, { id: uid(), date: today(), minutes }] })}/>}
        {page === 'Files' && <FilesPage userId={user.id} language={language} subjects={data.subjects || []} onSubjectsChange={subjects => update({ subjects })}/>} 
        {page === 'Timetable' && <TimetablePage userId={user.id} lessons={data.lessons || []} onLessonsChange={lessons => update({ lessons })} subjects={data.subjects || []} onSubjectsChange={subjects => update({ subjects })} language={language}/>}
        {page === 'AI assistant' && <Assistant/>}
        {page === 'Statistics' && <Statistics data={data}/>}
        <footer>Made for focused learning <span>·</span> StudyHub</footer>
      </div>
    </main>
  </div></LanguageContext.Provider>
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
  const language = useContext(LanguageContext)
  const translations: Record<string, string> = {
    'SATURDAY · YOUR PERSONAL WORKSPACE':'SAMSTAG · DEIN PERSÖNLICHER ARBEITSBEREICH',
    'Good to see you.':'Schön, dass du da bist.',
    "A little progress every day adds up. Here's your learning overview.":'Jeder kleine Fortschritt zählt. Hier ist deine Lernübersicht.',
    'BUILD YOUR KNOWLEDGE':'BAUE DEIN WISSEN AUF',
    'Vocabulary trainer':'Vokabeltrainer',
    'Collect words, practice active recall, and make them stick.':'Sammle Wörter und übe sie regelmäßig, damit sie im Gedächtnis bleiben.',
    'PLAN AHEAD':'VORAUSSCHAUEND PLANEN',
    'Calendar':'Kalender',
    'Keep lessons, exams, deadlines and plans in one place.':'Behalte Unterricht, Prüfungen, Abgaben und Termine im Blick.',
    'STAY ON TRACK':'BEHALTE DEN ÜBERBLICK',
    'Homework':'Hausaufgaben',
    'Break schoolwork into manageable next steps.':'Teile deine Schulaufgaben in überschaubare Schritte auf.',
    'COLLECT YOUR THOUGHTS':'SAMMLE DEINE GEDANKEN',
    'Notes':'Notizen',
    'A simple place for class notes, ideas and explanations.':'Ein Ort für Mitschriften, Ideen und Erklärungen.',
    'FOCUS ON ONE THING':'KONZENTRIERE DICH',
    'Study timer':'Lerntimer',
    'Give one task your full attention. Take breaks, then repeat.':'Konzentriere dich auf eine Aufgabe. Mache Pausen und wiederhole den Ablauf.',
    'LEARN WITH A LITTLE HELP':'LERNEN MIT UNTERSTÜTZUNG',
    'AI study assistant':'KI-Lernassistent',
    'Ask questions, get explanations and plan your learning.':'Stelle Fragen, lass dir Themen erklären und plane dein Lernen.',
    'SEE YOUR MOMENTUM':'SIEH DEINE FORTSCHRITTE',
    'Your statistics':'Deine Statistiken',
    'YOUR SCHOOL WEEK':'DEINE SCHULWOCHE',
    'Weekly timetable':'Wochenstundenplan',
    'YOUR STUDY MATERIALS':'DEINE LERNMATERIALIEN',
    'File Library':'Dateibibliothek',
    'Store and organize your school files by subject.':'Speichere und sortiere deine Schuldateien nach Fach.',
    "Progress isn't always loud. Here's what you've been building.":'Fortschritt ist nicht immer sofort sichtbar. Hier siehst du, was du erreicht hast.'
  }
  const tr = (value: string) => language === 'de' ? (translations[value] || value) : value
  return <div className="page-heading"><div><div className="eyebrow">{tr(eyebrow)}</div><h1>{tr(title)}</h1><p>{tr(subtitle)}</p></div>{action}</div>
}
function Dashboard({ data, setPage }: { data: StudyData; setPage: (p: Page) => void }) {
  const de = useContext(LanguageContext) === 'de'
  const pending = data.tasks.filter(t => !t.done)
  const dueWords = data.words.filter(w => !w.due || w.due <= today())
  const upcoming = [...data.events].filter(e => e.date >= today()).sort((a,b) => a.date.localeCompare(b.date)).slice(0,4)
  return <>
    <PageHeading eyebrow="SATURDAY · YOUR PERSONAL WORKSPACE" title="Good to see you." subtitle="A little progress every day adds up. Here's your learning overview." action={<button className="primary-btn" onClick={() => setPage('Homework')}><Plus size={17}/> {de ? "Aufgabe hinzufügen" : "Add a task"}</button>}/>
    <div className="welcome-banner"><div className="banner-copy"><span className="banner-tag"><Sparkles size={13}/> {de ? "DEIN PLATZ ZUM WACHSEN" : "YOUR SPACE TO GROW"}</span><h2>{de ? <>Mach den<br/><i>Unterschied.</i></> : <>Make today<br/><i>count.</i></>}</h2><p>{de ? "Bleib organisiert, lerne regelmäßig und mach weiter Fortschritte." : "Stay organized, learn consistently, and keep moving forward."}</p><button className="banner-btn" onClick={() => setPage('Vocabulary')}>{de ? "Lernen starten" : "Start learning"} <ChevronRight size={16}/></button></div><div className="banner-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="book-illustration"><BookOpen size={74}/><Sparkles className="sparkle s1"/><Sparkles className="sparkle s2"/></div><div className="float-note note-one"><Target size={15}/> {de ? "Weiter so!" : "Keep going!"}</div><div className="float-note note-two"><CheckCircle2 size={15}/> {de ? "Ein Schritt weiter" : "One step closer"}</div></div></div>
    <div className="section-title"><div><h2>{de ? "Deine Fortschritte" : "Your progress"}</h2><p>{de ? "Ein Überblick über deine Aktivitäten" : "A snapshot of your activity"}</p></div></div>
    <div className="stats-grid">
      <StatCard icon={<Languages/>} label={de ? "Vokabeln" : "Vocabulary"} value={String(data.words.length)} detail={`${dueWords.length} ${de ? "zur Wiederholung bereit" : "ready to review"}`} color="purple"/>
      <StatCard icon={<ClipboardList/>} label={de ? "Offene Aufgaben" : "Open tasks"} value={String(pending.length)} detail={`${data.tasks.filter(t=>t.done).length} ${de ? "erledigt" : "completed"}`} color="blue"/>
      <StatCard icon={<CalendarDays/>} label={de ? "Anstehende Termine" : "Upcoming events"} value={String(upcoming.length)} detail={de ? "In deinem Kalender" : "On your calendar"} color="orange"/>
      <StatCard icon={<Clock3/>} label={de ? "Lernzeit" : "Study time"} value={`${data.sessions.filter(s=>s.date===today()).reduce((a,s)=>a+s.minutes,0)}m`} detail="Today's focus time" color="green"/>
    </div>
    <div className="dashboard-columns"><section className="panel"><div className="panel-head"><div><h3>{de ? "Deine nächsten Aufgaben" : "Tasks to focus on"}</h3><p>{de ? "Deine nächsten Schritte" : "Your next steps"}</p></div><button className="text-btn" onClick={()=>setPage('Homework')}>{de ? "Alle anzeigen" : "View all"} <ChevronRight size={15}/></button></div>{pending.slice(0,4).length ? pending.slice(0,4).map(t=><div className="mini-row" key={t.id}><Circle size={17}/><div><b>{t.title}</b><small>{t.subject || (de ? 'Allgemein' : 'General')} · {t.due || (de ? 'Kein Abgabetermin' : 'No deadline')}</small></div><span className={`priority ${t.priority.toLowerCase()}`}>{t.priority}</span></div>) : <Empty text={de ? "Keine offenen Aufgaben. Gönn dir eine Pause!" : "No pending tasks. Enjoy the breathing room!"}/>}</section><section className="panel"><div className="panel-head"><div><h3>{de ? "Demnächst" : "Coming up"}</h3><p>{de ? "Deine nächsten Kalendereinträge" : "Your next calendar events"}</p></div><button className="text-btn" onClick={()=>setPage('Calendar')}>{de ? "Kalender" : "Calendar"} <ChevronRight size={15}/></button></div>{upcoming.length ? upcoming.map(e=><div className="event-row" key={e.id}><div className="date-tile"><b>{format(new Date(e.date+'T12:00:00'),'dd')}</b><small>{format(new Date(e.date+'T12:00:00'),'MMM')}</small></div><div><b>{e.title}</b><small>{e.time || (de ? 'Ganztägig' : 'All day')} · {e.kind}</small></div></div>) : <Empty text={de ? "Noch keine Termine geplant." : "No events planned yet."}/>}</section></div>
  </>
}
function StatCard({icon,label,value,detail,color}:{icon:React.ReactNode;label:string;value:string;detail:string;color:string}) { return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div> }
function Empty({text}:{text:string}) { return <div className="empty-state">{text}</div> }

function Vocabulary({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const de = useContext(LanguageContext) === 'de'
  const [term,setTerm]=useState(''),[meaning,setMeaning]=useState(''),[subject,setSubject]=useState('English'),[index,setIndex]=useState(0),[revealed,setRevealed]=useState(false),[filter,setFilter]=useState('')
  const words=data.words.filter(w=>!filter||w.subject.toLowerCase().includes(filter.toLowerCase()))
  const word=words[index % Math.max(words.length,1)]
  const add=()=>{if(!term.trim()||!meaning.trim())return;update({words:[...data.words,{id:uid(),term:term.trim(),meaning:meaning.trim(),subject,box:0,due:today(),createdAt:today()}]});setTerm('');setMeaning('')}
  const rate=(known:boolean)=>{if(!word)return;update({words:data.words.map(w=>w.id===word.id?{...w,box:known?Math.min(5,w.box+1):0,due:format(addDays(new Date(),known?Math.min(14,Math.pow(2,w.box+1)):0),'yyyy-MM-dd')}:w)});setRevealed(false);setIndex(i=>(i+1)%Math.max(words.length,1))}
  return <><PageHeading eyebrow="BUILD YOUR KNOWLEDGE" title="Vocabulary trainer" subtitle="Collect words, practice active recall, and make them stick."/><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>{de ? "Lernkarten" : "Practice deck"}</h3><p>{words.length} words · {words.filter(w=>w.due<=today()).length} due for review</p></div><select className="small-select" value={filter} onChange={e=>{setFilter(e.target.value);setIndex(0)}}><option value="">{de ? "Alle Fächer" : "All subjects"}</option>{[...new Set(data.words.map(w=>w.subject))].map(s=><option key={s}>{s}</option>)}</select></div>{word?<><div className="flashcard"><div className="card-kicker">{word.subject} · LEVEL {word.box+1}</div><div className="card-word">{revealed?word.meaning:word.term}</div><div className="card-hint">{revealed ? (de ? 'Bedeutung' : 'Meaning') : (de ? 'Versuche, dich zu erinnern' : 'Try to remember the meaning')}</div><button className="primary-btn" onClick={()=>setRevealed(!revealed)}>{revealed ? (de ? 'Wort anzeigen' : 'Show word') : (de ? 'Antwort anzeigen' : 'Reveal answer')}</button></div>{revealed&&<div className="rate-row"><button className="secondary-btn" onClick={()=>rate(false)}>{de ? "Weiter üben" : "Need practice"}</button><button className="success-btn" onClick={()=>rate(true)}><Check size={16}/> {de ? "Gewusst" : "I knew it"}</button></div>}<div className="deck-controls"><button className="icon-btn" onClick={()=>{setIndex(i=>(i-1+words.length)%words.length);setRevealed(false)}}><ChevronLeft/></button><span>{index+1} / {words.length}</span><button className="icon-btn" onClick={()=>{setIndex(i=>(i+1)%words.length);setRevealed(false)}}><ChevronRight/></button></div></>:<Empty text={de ? "Füge dein erstes Wort hinzu, um zu üben." : "Add your first word to start practicing."}/>}</section><section className="panel"><div className="panel-head"><div><h3>{de ? "Vokabel hinzufügen" : "Add vocabulary"}</h3><p>{de ? "Erstelle deine eigenen Lernkarten" : "Create your own study cards"}</p></div><span className="soft-icon"><Plus/></span></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>{de ? "Wort oder Ausdruck" : "Word or phrase"}<input value={term} onChange={e=>setTerm(e.target.value)} placeholder="e.g. perseverance" required/></label><label>{de ? "Bedeutung / Übersetzung" : "Meaning / translation"}<textarea value={meaning} onChange={e=>setMeaning(e.target.value)} placeholder="Write the definition or translation…" required rows={3}/></label><label>{de ? "Fach" : "Subject"}<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="English"/></label><button className="primary-btn full-btn"><Plus size={16}/> {de ? "Zu den Vokabeln hinzufügen" : "Add to vocabulary"}</button></form><div className="list-divider"/><h3 className="subheading">{de ? "Deine Vokabeln" : "Your words"}</h3>{data.words.slice(-5).reverse().map(w=><div className="word-row" key={w.id}><div><b>{w.term}</b><small>{w.meaning}</small></div><button className="icon-btn danger" onClick={()=>update({words:data.words.filter(x=>x.id!==w.id)})}><Trash2 size={16}/></button></div>)}</section></div></>
}

function CalendarPage({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const de = useContext(LanguageContext) === 'de'
  const [month,setMonth]=useState(new Date()),[title,setTitle]=useState(''),[date,setDate]=useState(today()),[time,setTime]=useState('09:00'),[kind,setKind]=useState('Study')
  const days=eachDayOfInterval({start:startOfMonth(month),end:endOfMonth(month)})
  const add=()=>{if(!title.trim())return;update({events:[...data.events,{id:uid(),title,date,time,kind}]});setTitle('')}
  return <><PageHeading eyebrow="PLAN AHEAD" title="Calendar" subtitle="Keep lessons, exams, deadlines and plans in one place."/><div className="calendar-layout"><section className="panel calendar-panel"><div className="calendar-toolbar"><button className="icon-btn" onClick={()=>setMonth(addDays(startOfMonth(month),-1))}><ChevronLeft/></button><h2>{format(month,'MMMM yyyy')}</h2><button className="icon-btn" onClick={()=>setMonth(addDays(endOfMonth(month),1))}><ChevronRight/></button><button className="text-btn today-btn" onClick={()=>setMonth(new Date())}>{de ? "Heute" : "Today"}</button></div><div className="calendar-grid">{(de ? ['Mo','Di','Mi','Do','Fr','Sa','So'] : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']).map(d=><div className="weekday" key={d}>{d}</div>)}{Array.from({length:(startOfMonth(month).getDay()+6)%7},(_,i)=><div key={'blank'+i}/ >)}{days.map(day=>{const key=format(day,'yyyy-MM-dd'),ev=data.events.filter(e=>e.date===key);return <button key={key} className={`calendar-day ${isSameDay(day,new Date())?'is-today':''} ${!isSameMonth(day,month)?'muted':''}`} onClick={()=>setDate(key)}><span>{format(day,'d')}</span>{ev.slice(0,2).map(e=><i key={e.id}>{e.title}</i>)}</button>})}</div></section><section className="panel"><div className="panel-head"><div><h3>{de ? "Termin hinzufügen" : "Add an event"}</h3><p>{de ? "Trage etwas in deinen Kalender ein" : "Put something on your calendar"}</p></div><CalendarDays className="muted-icon"/></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>{de ? "Titel des Termins" : "Event title"}<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Biology test" required/></label><label>{de ? "Datum" : "Date"}<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label>{de ? "Uhrzeit" : "Time"}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label><label>{de ? "Art" : "Type"}<select value={kind} onChange={e=>setKind(e.target.value)}><option value="Study">{de ? "Lernen" : "Study"}</option><option value="Exam">{de ? "Prüfung" : "Exam"}</option><option value="Lesson">{de ? "Unterricht" : "Lesson"}</option><option value="Personal">{de ? "Privat" : "Personal"}</option></select></label><button className="primary-btn full-btn"><Plus size={16}/> {de ? "Termin hinzufügen" : "Add event"}</button></form><div className="list-divider"/><h3 className="subheading">{de ? "Ausgewählter Tag · " : "Selected day · "}{format(new Date(date+'T12:00:00'),'MMM d')}</h3>{data.events.filter(e=>e.date===date).map(e=><div className="word-row" key={e.id}><div><b>{e.title}</b><small>{e.time} · {e.kind}</small></div><button className="icon-btn danger" onClick={()=>update({events:data.events.filter(x=>x.id!==e.id)})}><Trash2 size={16}/></button></div>)}</section></div></>
}

function Homework({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const de = useContext(LanguageContext) === 'de'
 const [title,setTitle]=useState(''),[subject,setSubject]=useState(''),[due,setDue]=useState(today()),[priority,setPriority]=useState('Medium')
 const add=()=>{if(!title.trim())return;update({tasks:[...data.tasks,{id:uid(),title,subject,due,priority,done:false}]});setTitle('')}
 const tasks=[...data.tasks].sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due))
 return <><PageHeading eyebrow="STAY ON TRACK" title="Homework" subtitle="Break schoolwork into manageable next steps." action={<span className="count-pill">{data.tasks.filter(t=>!t.done).length} open tasks</span>}/><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>{de ? "Deine Aufgaben" : "Your assignments"}</h3><p>{de ? "Markiere Aufgaben als erledigt" : "Check things off as you finish"}</p></div></div>{tasks.length?tasks.map(t=><div className={`task-row ${t.done?'completed':''}`} key={t.id}><button className="check-button" onClick={()=>update({tasks:data.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)})}>{t.done?<CheckCircle2/>:<Circle/>}</button><div className="task-main"><b>{t.title}</b><small>{t.subject||'General'} · Due {t.due||'not set'}</small></div><span className={`priority ${t.priority.toLowerCase()}`}>{t.priority}</span><button className="icon-btn danger" onClick={()=>update({tasks:data.tasks.filter(x=>x.id!==t.id)})}><Trash2 size={16}/></button></div>):<Empty text={de ? "Noch keine Aufgaben. Füge eine hinzu." : "No assignments yet. Add one to get started."}/>}</section><section className="panel"><div className="panel-head"><div><h3>{de ? "Neue Aufgabe" : "New assignment"}</h3><p>{de ? "Halte sie fest, bevor du sie vergisst" : "Capture it before you forget"}</p></div><ClipboardList className="muted-icon"/></div><form className="form-stack" onSubmit={e=>{e.preventDefault();add()}}><label>{de ? "Was musst du erledigen?" : "What do you need to do?"}<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Finish maths worksheet" required/></label><label>{de ? "Fach" : "Subject"}<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Mathematics"/></label><label>{de ? "Fällig am" : "Due date"}<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label>{de ? "Priorität" : "Priority"}<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="Low">{de ? "Niedrig" : "Low"}</option><option value="Medium">{de ? "Mittel" : "Medium"}</option><option value="High">{de ? "Hoch" : "High"}</option></select></label><button className="primary-btn full-btn"><Plus size={16}/> {de ? "Aufgabe hinzufügen" : "Add assignment"}</button></form></section></div></>
}

function Notes({data,update}:{data:StudyData;update:(p:Partial<StudyData>)=>void}) {
  const de = useContext(LanguageContext) === 'de'
 const [selected,setSelected]=useState<string|null>(null),[title,setTitle]=useState(''),[body,setBody]=useState(''),[subject,setSubject]=useState('')
 const active=data.notes.find(n=>n.id===selected)
 const create=()=>{const n:Note={id:uid(),title:de?'Unbenannte Notiz':'Untitled note',body:'',subject:'',updatedAt:new Date().toISOString()};update({notes:[n,...data.notes]});setSelected(n.id);setTitle(n.title);setBody('');setSubject('')}
 const save=()=>{if(!active)return;update({notes:data.notes.map(n=>n.id===active.id?{...n,title:title||(de?'Unbenannte Notiz':'Untitled note'),body,subject,updatedAt:new Date().toISOString()}:n)})}
 useEffect(()=>{if(active){setTitle(active.title);setBody(active.body);setSubject(active.subject)}},[selected])
 return <><PageHeading eyebrow="COLLECT YOUR THOUGHTS" title="Notes" subtitle="A simple place for class notes, ideas and explanations." action={<button className="primary-btn" onClick={create}><Plus size={16}/> {de ? "Neue Notiz" : "New note"}</button>}/><div className="notes-layout"><section className="panel note-list">{data.notes.map(n=><button className={`note-item ${selected===n.id?'selected':''}`} key={n.id} onClick={()=>setSelected(n.id)}><b>{n.title}</b><small>{n.subject||(de?'Kein Fach':'No subject')} · {format(new Date(n.updatedAt),'MMM d')}</small><p>{n.body.slice(0,75)||(de?'Noch kein Inhalt':'No content yet')}</p></button>)}{!data.notes.length&&<Empty text={de ? "Deine Notizen erscheinen hier." : "Your notes will appear here."}/>}</section><section className="panel editor-panel">{active?<><input className="note-title-input" value={title} onChange={e=>setTitle(e.target.value)} onBlur={save}/><input className="subject-input" value={subject} onChange={e=>setSubject(e.target.value)} onBlur={save} placeholder={de ? "Fach / Klasse" : "Subject / class"}/><textarea className="note-editor" value={body} onChange={e=>setBody(e.target.value)} onBlur={save} placeholder={de ? "Schreibe deine Notizen…" : "Start writing your notes…"}/><div className="editor-footer"><span>{de ? "Wird beim Verlassen eines Feldes automatisch gespeichert" : "Autosaves when you leave a field"}</span><button className="icon-btn danger" onClick={()=>{update({notes:data.notes.filter(n=>n.id!==active.id)});setSelected(null)}}><Trash2 size={16}/></button></div></>:<Empty text={de ? "Wähle eine Notiz aus oder erstelle eine neue." : "Select a note or create a new one."}/>}</section></div></>
}

function Timer({onComplete}:{onComplete:(m:number)=>void}) {
  const de = useContext(LanguageContext) === 'de'
 const [minutes,setMinutes]=useState(25),[remaining,setRemaining]=useState(1500),[running,setRunning]=useState(false),[done,setDone]=useState(false)
 useEffect(()=>{if(!running)return;const id=window.setInterval(()=>setRemaining(v=>{if(v<=1){window.clearInterval(id);setRunning(false);setDone(true);onComplete(minutes);return 0}return v-1}),1000);return()=>window.clearInterval(id)},[running])
 const reset=(m=minutes)=>{setRunning(false);setDone(false);setMinutes(m);setRemaining(m*60)}
 const pct=1-remaining/(minutes*60)
 return <><PageHeading eyebrow="FOCUS ON ONE THING" title="Study timer" subtitle="Give one task your full attention. Take breaks, then repeat."/><div className="timer-wrap"><div className="timer-card"><div className="timer-label"><span className="live-dot"/> {running ? (de ? 'LERNZEIT LÄUFT' : 'FOCUS SESSION IN PROGRESS') : (de ? 'BEREIT, WENN DU ES BIST' : 'READY WHEN YOU ARE')}</div><div className="timer-ring" style={{'--progress':`${pct*100}%`} as React.CSSProperties}><div><strong>{String(Math.floor(remaining/60)).padStart(2,'0')}:{String(remaining%60).padStart(2,'0')}</strong><small>{done ? (de ? 'Einheit abgeschlossen' : 'Session complete') : running ? (de ? 'Bleib konzentriert' : 'Stay focused') : (de ? 'Minuten Konzentration' : 'Minutes of focus')}</small></div></div><div className="timer-presets">{[15,25,45,60].map(m=><button className={minutes===m?'selected':''} key={m} onClick={()=>reset(m)}>{m} min</button>)}</div><div className="timer-controls"><button className="primary-btn" onClick={()=>{setDone(false);setRunning(!running)}}>{running?<Pause size={18}/>:<Play size={18}/>} {running ? (de ? 'Pause' : 'Pause') : (de ? 'Fokus starten' : 'Start focus')}</button><button className="secondary-btn" onClick={()=>reset()}><RotateCcw size={17}/> {de ? "Zurücksetzen" : "Reset"}</button></div>{done&&<div className="success-message"><CheckCircle2 size={17}/> {de ? "Gut gemacht! Deine Lerneinheit wurde zu den Statistiken hinzugefügt." : "Great work! Your session was added to statistics."}</div>}</div><div className="timer-tip"><Sparkles size={19}/><div><b>{de ? "Ein kleines Fokusr-Ritual" : "A small focus ritual"}</b><p>Choose one task, silence distractions, and start the timer. You don't need to finish everything — just begin.</p></div></div></div></>
}


function FilesPage({ userId, language, subjects, onSubjectsChange }: {
  userId: string
  language: 'en' | 'de'
  subjects: string[]
  onSubjectsChange: (subjects: string[]) => void
}) {
  const de = language === 'de'
  const defaultSubjects = de
    ? ['Mathematik', 'Englisch', 'Deutsch', 'Biologie', 'Chemie', 'Physik', 'Geschichte', 'Geografie', 'Informatik', 'Kunst', 'Musik', 'Sport', 'Allgemein']
    : ['Mathematics', 'English', 'German', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'Computer Science', 'Art', 'Music', 'Sports', 'General']
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState('All')
  const [uploadFolder, setUploadFolder] = useState(de ? 'Allgemein' : 'General')
  const [newFolder, setNewFolder] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'grid' | 'list'>('list')
  const [sort, setSort] = useState<'newest' | 'name' | 'size'>('newest')

  const refresh = async () => {
    try { setFiles(await listFiles()); setMessage('') }
    catch (e: any) { setMessage(e.message || (de ? 'Dateien konnten nicht geladen werden.' : 'Could not load files.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [userId])

  const folders = [...new Set([...defaultSubjects, ...subjects, ...files.map(f => f.folder).filter(Boolean)])]
  const counts = (name: string) => files.filter(f => f.folder === name).length
  const filtered = files.filter(f =>
    (folder === 'All' || f.folder === folder) &&
    `${f.name} ${f.folder} ${(f.tags || []).join(' ')}`.toLowerCase().includes(search.toLowerCase())
  ).sort((a,b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'size' ? b.size_bytes-a.size_bytes : b.created_at.localeCompare(a.created_at))

  const addFolder = () => {
    const name = newFolder.trim()
    if (!name) return
    const exists = folders.some(f => f.toLocaleLowerCase() === name.toLocaleLowerCase())
    if (exists) { setMessage(de ? 'Dieser Fachordner existiert bereits.' : 'That subject folder already exists.'); return }
    onSubjectsChange([...subjects, name])
    setUploadFolder(name)
    setFolder(name)
    setNewFolder('')
    setMessage(de ? `Ordner „${name}“ wurde hinzugefügt.` : `Folder "${name}" added.`)
  }
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true); setMessage(de ? 'Dateien werden hochgeladen…' : 'Uploading files…')
    try {
      for (const file of Array.from(list)) await uploadFile(userId, file, uploadFolder)
      await refresh()
      setFolder(uploadFolder)
      setMessage(de ? 'Dateien erfolgreich hochgeladen.' : 'Files uploaded successfully.')
    } catch (e: any) { setMessage(e.message || (de ? 'Upload fehlgeschlagen.' : 'Upload failed.')) }
    finally { setBusy(false) }
  }
  const open = async (file: LibraryFile) => {
    try {
      const url = await getFileUrl(file.storage_path)
      const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.click()
    } catch (e: any) { setMessage(e.message || (de ? 'Datei konnte nicht geöffnet werden.' : 'Could not open file.')) }
  }
  const rename = async (file: LibraryFile) => {
    const name = window.prompt(de ? 'Neuer Dateiname:' : 'New file name:', file.name)
    if (!name?.trim()) return
    const nextFolder = window.prompt(de ? 'Fachordner:' : 'Subject folder:', file.folder)
    if (nextFolder === null) return
    const cleanFolder = nextFolder.trim() || (de ? 'Allgemein' : 'General')
    if (!subjects.includes(cleanFolder) && !defaultSubjects.includes(cleanFolder)) onSubjectsChange([...subjects, cleanFolder])
    try { await renameFile(file.id, name.trim(), cleanFolder); await refresh() }
    catch (e: any) { setMessage(e.message || (de ? 'Datei konnte nicht geändert werden.' : 'Could not update file.')) }
  }
  const remove = async (file: LibraryFile) => {
    if (!window.confirm(de ? `„${file.name}“ wirklich löschen?` : `Delete "${file.name}"?`)) return
    try { await deleteFile(file); await refresh() }
    catch (e: any) { setMessage(e.message || (de ? 'Löschen fehlgeschlagen.' : 'Delete failed.')) }
  }
  const size = (n: number) => n < 1048576 ? `${Math.max(1,Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`
  const fileIcon = (file: LibraryFile) => {
    const type = (file.mime_type || '').toLowerCase()
    if (type.startsWith('image/')) return <FileImage size={20}/>
    if (type.includes('spreadsheet') || type.includes('excel') || type.includes('csv')) return <FileSpreadsheet size={20}/>
    if (type.includes('zip') || type.includes('compressed')) return <FileArchive size={20}/>
    if (type.startsWith('video/')) return <FileVideo size={20}/>
    if (type.startsWith('audio/')) return <FileAudio size={20}/>
    return <GenericFile size={20}/>
  }
  return <div className="drive-page">
    <div className="drive-heading">
      <div><div className="eyebrow">{de ? 'DEINE LERNMATERIALIEN' : 'YOUR STUDY MATERIALS'}</div><h1>{de ? 'Dateien' : 'My Drive'}</h1><p>{de ? 'Alle Schulunterlagen an einem übersichtlichen Ort.' : 'All your school files, organized in one place.'}</p></div>
      <label className="primary-btn drive-upload"><Upload size={17}/>{de ? 'Hochladen' : 'Upload'}<input type="file" multiple onChange={e => { void add(e.target.files); e.target.value = '' }} disabled={busy}/></label>
    </div>
    <div className="drive-layout">
      <aside className="drive-sidebar">
        <button className={`drive-nav-item ${folder === 'All' ? 'active' : ''}`} onClick={() => { setFolder('All'); setUploadFolder(de ? 'Allgemein' : 'General') }}><Folder size={18}/>{de ? 'Meine Dateien' : 'My Drive'}<span>{files.length}</span></button>
        <div className="drive-side-label">{de ? 'FACHORDNER' : 'SUBJECT FOLDERS'}</div>
        <div className="drive-folder-list">
          {folders.map(f => <button key={f} className={`drive-nav-item ${folder === f ? 'active' : ''}`} onClick={() => { setFolder(f); setUploadFolder(f) }}><Folder size={17}/><span className="drive-folder-name">{f}</span><small>{counts(f)}</small></button>)}
        </div>
        <div className="drive-new-folder">
          <label>{de ? 'Neuen Fachordner' : 'New subject folder'}</label>
          <div><input value={newFolder} onChange={e => setNewFolder(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addFolder() }} placeholder={de ? 'Fachname' : 'Subject name'}/><button className="icon-btn" onClick={addFolder} title={de ? 'Ordner hinzufügen' : 'Add folder'}><FolderPlus size={17}/></button></div>
        </div>
      </aside>
      <section className="drive-content">
        <div className="drive-toolbar">
          <div className="drive-search"><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder={de ? 'In Dateien suchen' : 'Search in files'}/>{search && <button className="icon-btn" onClick={() => setSearch('')}><X size={15}/></button>}</div>
          <div className="drive-controls">
            <label className="drive-sort"><ArrowUpDown size={15}/><select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="newest">{de ? 'Neueste zuerst' : 'Newest first'}</option><option value="name">{de ? 'Name' : 'Name'}</option><option value="size">{de ? 'Größe' : 'Size'}</option></select></label>
            <div className="drive-view-toggle"><button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} title={de ? 'Listenansicht' : 'List view'}><ListIcon size={17}/></button><button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} title={de ? 'Rasteransicht' : 'Grid view'}><Grid2X2 size={17}/></button></div>
          </div>
        </div>
        <div className="drive-breadcrumb"><Folder size={16}/><span>{folder === 'All' ? (de ? 'Meine Dateien' : 'My Drive') : folder}</span><span className="drive-result-count">{filtered.length} {de ? 'Dateien' : 'files'}</span></div>
        {message && <p className="library-status" role="status">{message}</p>}
        {busy && <p className="drive-loading">{de ? 'Upload läuft…' : 'Uploading…'}</p>}
        {loading ? <div className="drive-empty">{de ? 'Dateien werden geladen…' : 'Loading files…'}</div> :
          !filtered.length ? <div className="drive-empty"><Folder size={38}/><b>{de ? 'Dieser Ordner ist leer' : 'This folder is empty'}</b><span>{de ? 'Lade Dateien hoch oder wähle einen anderen Fachordner.' : 'Upload files or choose another subject folder.'}</span></div> :
          view === 'grid' ? <div className="drive-grid">{filtered.map(file=><article className="drive-file-card" key={file.id} onDoubleClick={() => void open(file)}><div className="drive-file-preview">{fileIcon(file)}</div><div className="drive-file-info"><b title={file.name}>{file.name}</b><small>{file.folder} · {size(file.size_bytes)}</small></div><div className="drive-card-actions"><button onClick={() => void open(file)}>{de ? 'Öffnen' : 'Open'}</button><button onClick={() => void rename(file)}>{de ? 'Umbenennen' : 'Rename'}</button><button onClick={() => void remove(file)} title={de ? 'Löschen' : 'Delete'}><Trash2 size={15}/></button></div></article>)}</div> :
          <div className="drive-list">
            <div className="drive-list-head"><span>{de ? 'Name' : 'Name'}</span><span>{de ? 'Fach' : 'Subject'}</span><span>{de ? 'Dateigröße' : 'File size'}</span><span>{de ? 'Hinzugefügt' : 'Added'}</span><span/></div>
            {filtered.map(file=><div className="drive-list-row" key={file.id}><button className="drive-file-name" onClick={() => void open(file)}>{fileIcon(file)}<span>{file.name}</span></button><span>{file.folder}</span><span>{size(file.size_bytes)}</span><span>{new Date(file.created_at).toLocaleDateString(de ? 'de-DE' : 'en-US')}</span><div className="drive-row-actions"><button onClick={() => void open(file)} title={de ? 'Öffnen' : 'Open'}><MoreHorizontal size={17}/></button><button onClick={() => void rename(file)} title={de ? 'Umbenennen' : 'Rename'}><Settings size={16}/></button><button onClick={() => void remove(file)} title={de ? 'Löschen' : 'Delete'}><Trash2 size={16}/></button></div></div>)}
          </div>
        }
      </section>
    </div>
  </div>
}

function TimetablePage({ userId, lessons, onLessonsChange, subjects, onSubjectsChange, language }: {
  userId: string
  lessons: TimetableLesson[]
  onLessonsChange: (lessons: TimetableLesson[]) => void
  subjects: string[]
  onSubjectsChange: (subjects: string[]) => void
  language: 'en' | 'de'
}) {
  const de = language === 'de'
  const days = de ? ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  const defaults = de
    ? ['Mathematik','Englisch','Deutsch','Biologie','Chemie','Physik','Geschichte','Geografie','Informatik','Kunst','Musik','Sport']
    : ['Mathematics','English','German','Biology','Chemistry','Physics','History','Geography','Computer Science','Art','Music','Sports']
  const availableSubjects = [...new Set([...defaults, ...subjects, ...lessons.map(l => l.subject).filter(Boolean)])]
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [editing, setEditing] = useState<TimetableLesson | null>(null)
  const [newSubject, setNewSubject] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { listFiles().then(setFiles).catch(e => setError(e.message || (de ? 'Dateien konnten nicht geladen werden.' : 'Could not load files.'))) }, [userId])
  const emptyLesson = (day: number, period: number): TimetableLesson => ({
    id: uid(), day, period, subject: '', start: '', end: '', room: '', teacher: '', notes: '', kind: 'Lesson', fileIds: []
  })
  const addSubject = () => {
    const name = newSubject.trim()
    if (!name) return
    if (availableSubjects.some(s => s.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setError(de ? 'Dieses Fach ist bereits vorhanden.' : 'That subject already exists.')
      return
    }
    onSubjectsChange([...subjects, name])
    if (editing) setEditing({...editing, subject:name})
    setNewSubject('')
    setError('')
  }
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    const subject = editing.subject.trim()
    if (!subject) { setError(de ? 'Bitte wähle ein Fach aus oder gib einen Namen ein.' : 'Please choose or enter a subject.'); return }
    const normalized = {...editing, subject, fileIds: editing.fileIds || []}
    const next = [...lessons.filter(l => l.id !== normalized.id), normalized].sort((a,b)=>a.day-b.day || a.period-b.period)
    onLessonsChange(next)
    if (!subjects.some(s => s.toLocaleLowerCase() === subject.toLocaleLowerCase()) && !defaults.some(s => s.toLocaleLowerCase() === subject.toLocaleLowerCase())) onSubjectsChange([...subjects, subject])
    setEditing(null); setError('')
  }
  const remove = () => {
    if (!editing) return
    onLessonsChange(lessons.filter(l => l.id !== editing.id)); setEditing(null); setError('')
  }
  const openFile = async (file: LibraryFile) => {
    try {
      const url = await getFileUrl(file.storage_path)
      const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click()
    } catch (e: any) { setError(e.message || (de ? 'Datei konnte nicht geöffnet werden.' : 'Could not open file.')) }
  }
  const kindLabel = (k: TimetableLesson['kind']) => de
    ? ({Lesson:'Unterricht',Test:'Test', 'Class test':'Klassenarbeit',Exam:'Prüfung',Other:'Sonstiges'}[k])
    : k
  return <>
    <PageHeading eyebrow={de ? 'DEINE SCHULWOCHE' : 'YOUR SCHOOL WEEK'} title={de ? 'Wochenstundenplan' : 'Weekly timetable'} subtitle={de ? 'Trage Stunden ein und verknüpfe Lernmaterialien, Tests und Klassenarbeiten.' : 'Add lessons and link study materials, tests and class assignments.'}
      action={<button type="button" className="primary-btn" onClick={() => {setError('');setEditing(emptyLesson(1,1))}}><Plus size={17}/>{de ? 'Stunde hinzufügen' : 'Add lesson'}</button>} />
    <section className="panel subject-manager">
      <div className="panel-head"><div><h3>{de ? 'Meine Fächer' : 'My subjects'}</h3><p>{de ? 'Fächer werden auch in deiner Dateibibliothek verwendet.' : 'Subjects are also available in your file library.'}</p></div><span className="soft-icon"><GraduationCap/></span></div>
      <form className="subject-add-form" onSubmit={e=>{e.preventDefault();addSubject()}}><input value={newSubject} onChange={e=>setNewSubject(e.target.value)} placeholder={de ? 'Neues Fach eingeben…' : 'Enter a new subject…'}/><button className="primary-btn" type="submit"><Plus size={16}/>{de ? 'Fach hinzufügen' : 'Add subject'}</button></form>
      <div className="subject-chip-list">{availableSubjects.map(s=><span className="subject-chip" key={s}>{s}</span>)}</div>
    </section>
    <section className="panel timetable-panel">
      <div className="timetable-grid">
        <div className="timetable-corner">{de ? 'Stunde' : 'Period'}</div>
        {days.map((d,i)=><div className="timetable-day" key={d}>{d}</div>)}
        {Array.from({length:8},(_,p)=><Fragment key={p}>
          <div className="timetable-period">{p+1}</div>
          {days.map((_,d)=>{
            const lesson = lessons.find(l => l.day === d+1 && l.period === p+1)
            return <button type="button" key={`${d}-${p}`} className={`timetable-cell ${lesson ? 'has-lesson' : ''}`} onClick={() => {setError('');setEditing(lesson ? {...lesson, fileIds:[...(lesson.fileIds||[])]} : emptyLesson(d+1,p+1))}}>
              {lesson ? <><b>{lesson.subject}</b><small>{lesson.start}{lesson.end ? `–${lesson.end}` : ''}{lesson.room ? ` · ${lesson.room}` : ''}</small><span className={`lesson-kind ${lesson.kind !== 'Lesson' ? 'special' : ''}`}>{kindLabel(lesson.kind)}</span>{lesson.fileIds?.length > 0 && <small><FileText size={12}/> {lesson.fileIds.length} {de ? 'Dateien' : 'files'}</small>}</> : <Plus size={16}/>}
            </button>
          })}
        </Fragment>)}
      </div>
      <p className="timetable-hint">{de ? 'Klicke auf ein Feld, um eine Stunde hinzuzufügen oder zu bearbeiten.' : 'Select a cell to add or edit a lesson.'}</p>
    </section>
    {editing && <section className="panel timetable-editor" id="lesson-editor">
      <form onSubmit={save}>
        <div className="panel-head"><div><h3>{de ? 'Stunde bearbeiten' : 'Edit lesson'}</h3><p>{days[editing.day-1]} · {de ? 'Stunde' : 'Period'} {editing.period}</p></div><button type="button" className="icon-btn" onClick={() => setEditing(null)}><X/></button></div>
        <div className="timetable-form">
          <label>{de ? 'Fach' : 'Subject'}<input list="studyhub-subject-list" value={editing.subject} onChange={e => setEditing({...editing,subject:e.target.value})} placeholder={de ? 'Fach auswählen oder eingeben' : 'Choose or type a subject'} required/><datalist id="studyhub-subject-list">{availableSubjects.map(s=><option key={s} value={s}/>)}</datalist></label>
          <label>{de ? 'Art' : 'Type'}<select value={editing.kind} onChange={e => setEditing({...editing,kind:e.target.value as TimetableLesson['kind']})}>{(['Lesson','Test','Class test','Exam','Other'] as const).map(k=><option key={k} value={k}>{kindLabel(k)}</option>)}</select></label>
          <label>{de ? 'Beginn' : 'Start'}<input type="time" value={editing.start} onChange={e => setEditing({...editing,start:e.target.value})}/></label>
          <label>{de ? 'Ende' : 'End'}<input type="time" value={editing.end} onChange={e => setEditing({...editing,end:e.target.value})}/></label>
          <label>{de ? 'Raum' : 'Room'}<input value={editing.room} onChange={e => setEditing({...editing,room:e.target.value})}/></label>
          <label>{de ? 'Lehrkraft' : 'Teacher'}<input value={editing.teacher} onChange={e => setEditing({...editing,teacher:e.target.value})}/></label>
          <label className="wide-field">{de ? 'Notizen / Informationen' : 'Notes / information'}<textarea value={editing.notes} onChange={e => setEditing({...editing,notes:e.target.value})} rows={3}/></label>
        </div>
        <div className="lesson-files"><b>{de ? 'Dateien aus deiner Bibliothek verknüpfen' : 'Link files from your library'}</b>
          {!files.length && <p>{de ? 'Noch keine Dateien hochgeladen.' : 'No files uploaded yet.'}</p>}
          {files.map(file=><div className="lesson-file-option" key={file.id}><label><input type="checkbox" checked={(editing.fileIds||[]).includes(file.id)} onChange={e=>setEditing({...editing,fileIds:e.target.checked?[...(editing.fileIds||[]),file.id]:(editing.fileIds||[]).filter(id=>id!==file.id)})}/><span>{file.name}</span><small>{file.folder}</small></label><button type="button" className="text-link" onClick={()=>void openFile(file)}>{de ? 'Öffnen' : 'Open'}</button></div>)}
        </div>
        {error && <p className="library-status" role="alert">{error}</p>}
        <div className="file-actions"><button className="primary-btn" type="submit">{de ? 'Stunde speichern' : 'Save lesson'}</button>{lessons.some(l=>l.id===editing.id)&&<button type="button" className="secondary-btn danger" onClick={remove}>{de ? 'Stunde löschen' : 'Delete lesson'}</button>}<button type="button" className="secondary-btn" onClick={()=>setEditing(null)}>{de ? 'Abbrechen' : 'Cancel'}</button></div>
      </form>
    </section>}
  </>
}

function Assistant() {
  const de = useContext(LanguageContext) === 'de'
 const [messages,setMessages]=useState<{role:string;content:string}[]>([{role:'assistant',content:de?'Hallo! Ich bin dein StudyHub-Lernassistent. Ich kann dir Themen erklären, Lernpläne erstellen oder dich abfragen. Verbinde einen sicheren KI-Server, um Antworten zu generieren.':'Hi! I’m your StudyHub study assistant. I can help explain topics, make study plans, or quiz you. Connect a secure AI backend to enable generated answers.'}])
 const [input,setInput]=useState(''),[busy,setBusy]=useState(false)
 const send=async()=>{if(!input.trim()||busy)return;const q=input.trim();setInput('');setMessages(m=>[...m,{role:'user',content:q}]);const endpoint=import.meta.env.VITE_AI_ENDPOINT as string|undefined;if(!endpoint){setMessages(m=>[...m,{role:'assistant',content:'The AI connection is not configured yet. Add VITE_AI_ENDPOINT pointing to your own server-side AI proxy. Keep provider API keys on the server — never in this frontend.'}]);return}setBusy(true);try{const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:q})});if(!res.ok)throw new Error('Request failed');const result=await res.json();setMessages(m=>[...m,{role:'assistant',content:result.reply||result.message||'No response text returned.'}])}catch{setMessages(m=>[...m,{role:'assistant',content:'I could not reach the AI service. Check your server endpoint and try again.'}])}finally{setBusy(false)}}
 return <><PageHeading eyebrow="LEARN WITH A LITTLE HELP" title="AI study assistant" subtitle="Ask questions, get explanations and plan your learning."/><div className="chat-panel panel"><div className="chat-top"><div className="assistant-avatar"><Sparkles/></div><div><b>{de ? "StudyHub Lernassistent" : "StudyHub assistant"}</b><small><span className="live-dot"/> {de ? "Lernunterstützung" : "Study support"}</small></div><span className="beta-tag">BETA</span></div><div className="chat-messages">{messages.map((m,i)=><div className={`chat-message ${m.role}`} key={i}><div className="message-avatar">{m.role==='assistant'?<Sparkles size={15}/>: 'S'}</div><div className="message-bubble">{m.content}</div></div>)}{busy&&<div className="typing">Thinking…</div>}</div><div className="chat-suggestions">{(de ? ['Erkläre ein schwieriges Thema','Erstelle einen Lernplan','Frage mich zu Biologie ab'] : ['Explain a difficult topic','Make me a study plan','Quiz me on biology']).map(s=><button key={s} onClick={()=>setInput(s)}>{s}</button>)}</div><form className="chat-input" onSubmit={e=>{e.preventDefault();send()}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder={de ? "Frage deinen Lernassistenten…" : "Ask your study assistant…"} /><button className="primary-btn" disabled={busy}><MessageCircle size={17}/> {de ? "Senden" : "Send"}</button></form></div></>
}

function Statistics({data}:{data:StudyData}) {
  const de = useContext(LanguageContext) === 'de'
 const total=data.sessions.reduce((a,s)=>a+s.minutes,0),completed=data.tasks.filter(t=>t.done).length,rate=data.tasks.length?Math.round(completed/data.tasks.length*100):0
 const days=Array.from({length:7},(_,i)=>{const d=format(addDays(new Date(),i-6),'yyyy-MM-dd');return {day:format(addDays(new Date(),i-6),'EEE'),mins:data.sessions.filter(s=>s.date===d).reduce((a,s)=>a+s.minutes,0)}})
 const max=Math.max(60,...days.map(d=>d.mins))
 return <><PageHeading eyebrow="SEE YOUR MOMENTUM" title="Your statistics" subtitle="Progress isn't always loud. Here's what you've been building."/><div className="stats-grid"><StatCard icon={<Clock3/>} label={de ? "Gesamte Lernzeit" : "Total study time"} value={`${Math.floor(total/60)}h ${total%60}m`} detail={de ? "Erfasste Lerneinheiten" : "Recorded focus sessions"} color="purple"/><StatCard icon={<Languages/>} label={de ? "Vokabeln" : "Vocabulary"} value={String(data.words.length)} detail="Words in your collection" color="blue"/><StatCard icon={<CheckCircle2/>} label={de ? "Erledigte Aufgaben" : "Tasks completed"} value={String(completed)} detail={`${rate}% ${de ? "Erledigungsquote" : "completion rate"}`} color="green"/><StatCard icon={<CalendarDays/>} label={de ? "Geplante Termine" : "Events planned"} value={String(data.events.length)} detail={de ? "In deinem Kalender" : "Across your calendar"} color="orange"/></div><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>{de ? "Lernaktivität" : "Study activity"}</h3><p>{de ? "Konzentrierte Minuten · letzte 7 Tage" : "Minutes focused · last 7 days"}</p></div><Activity className="muted-icon"/></div><div className="bar-chart">{days.map(d=><div className="bar-column" key={d.day}><span>{d.mins||''}</span><div className="bar-track"><i style={{height:`${Math.max(3,d.mins/max*100)}%`}}/></div><small>{d.day}</small></div>)}</div></section><section className="panel"><div className="panel-head"><div><h3>{de ? "Aufgabenerledigung" : "Task completion"}</h3><p>{de ? "Bleib dran" : "Keep chipping away"}</p></div><Target className="muted-icon"/></div><div className="completion-ring" style={{'--progress':`${rate*3.6}deg`} as React.CSSProperties}><div><b>{rate}%</b><small>{de ? "Erledigt" : "Completed"}</small></div></div><div className="completion-legend"><span><i className="legend-done"/> {completed} {de ? "erledigt" : "completed"}</span><span><i className="legend-open"/> {data.tasks.length-completed} {de ? "übrig" : "remaining"}</span></div></section></div></>
}
