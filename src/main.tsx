import { Component, type ReactNode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronRight,
  Clock3,
  Compass,
  GraduationCap,
  Grid2x2,
  History as HistoryIcon,
  Menu,
  RefreshCcw,
  Settings as SettingsIcon,
  Shield,
  Swords,
  Target,
  X,
} from 'lucide-react'
import { chapters, lessons } from './content/lessons'

import { chapterInsights } from './insights'
import { db } from './db'
import { Curriculum, LessonRoute } from './Learning'
import { Play } from './Play'
import { Analysis } from './Analysis'
import { History, ReviewPage, Settings } from './Personal'
import './styles.css'
const number = (n: number) => String(n).padStart(2, '0')
class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  componentDidCatch(error: Error) {
    console.error('画面の表示に失敗', error.message)
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="panel" role="alert">
      <h1>画面を表示できませんでした</h1>
      <p>もう一度読み込むか、ホームから別の画面を開いてください。</p>
      <button onClick={() => window.location.reload()}>再読み込み</button>
      <Link to="/">ホームに戻る</Link>
    </section>
  }
}
const links = [
  { path: '/', name: 'ホーム', icon: Grid2x2 },
  { path: '/lessons', name: '講義一覧', icon: BookOpen },
  { path: '/drills', name: '戦術問題', icon: Target },
  { path: '/play', name: 'CPU対局', icon: Swords },
  { path: '/analysis', name: '棋譜分析', icon: Activity },
  { path: '/review', name: '復習', icon: RefreshCcw },
  { path: '/history', name: '学習記録', icon: BarChart3 },
]
function Home() {
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? [],
    attempts = useLiveQuery(() => db.attempts.toArray(), []) ?? [],
    due =
      useLiveQuery(
        () => db.review.where('due').belowOrEqual(Date.now()).count(),
        [],
      ) ?? 0
  const lastGame = useLiveQuery(() => db.games.orderBy('date').last(), [])
  const exam = progress
    .filter((p) => p.id % 6 === 0 && p.complete && p.answers.length)
    .sort((a, b) => b.updated - a.updated)[0]
  const weakness = chapterInsights(attempts)[0]
  const done = progress.filter((x) => x.complete).length
  const recent = progress
    .filter((x) => !x.complete)
    .sort((a, b) => b.updated - a.updated)[0]
  const l =
    lessons[
      (recent?.id ??
        lessons.find((x) => !progress.some((p) => p.id === x.id && p.complete))
          ?.id ??
        1) - 1
    ]
  const stats = [
    { icon: GraduationCap, name: '修了した講義', num: done, unit: '/ 48' },
    {
      icon: Clock3,
      name: '学習時間',
      num: Math.floor(progress.reduce((n, p) => n + p.seconds, 0) / 60),
      unit: '分',
    },
    {
      icon: Target,
      name: '演習正答率',
      num: attempts.length
        ? Math.round(
            (100 * attempts.filter((a) => a.ok).length) / attempts.length,
          )
        : '—',
      unit: '%',
    },
    { icon: HistoryIcon, name: '復習する局面', num: due, unit: '件' },
  ]
  return (
    <>
      <header className="pageHead homeTitle">
        <div>
          <h1>学習ホーム</h1>
          <p>{done || recent ? "前回の記録から、今日の一手へ。" : "CHESS ACADEMY へようこそ。まず実演を見て、同じ一手を試しましょう。"}</p>
        </div>
        <Link to="/history" className="textLink">
          <BarChart3 size={16} /> 学習記録 <ChevronRight size={14} />
        </Link>
      </header>
      <section className="hero">
        <div className="heroArt" />
        <div className="heroCopy">
          <div className="heroMeta">
            <span>
              <BookOpen size={14} />{' '}
              {done === 48
                ? '全48講義修了'
                : recent
                  ? '受講中の講義'
                  : '次の講義'}
            </span>
            <b>LESSON {number(l.id)}</b>
          </div>
          <p className="heroChapter">
            第 {number(l.chapter + 1)} 章　{chapters[l.chapter]}
          </p>
          <h2>
            {l.id === 1 ? (
              <>
                チェスとは何か
                <br />
                盤面と勝利条件
              </>
            ) : (
              l.title
            )}
          </h2>
          <p>{l.goal}。</p>
          <Link className="primary" to={'/lesson/' + l.id}>
            {done === 48
              ? '第1講を読み返す'
              : recent
                ? '前回の続きから学ぶ'
                : done ? "次の講義を始める" : "最初の講義を始める"}{' '}
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <section className="homeSection">
        <div className="sectionHead">
          <h2>学習の進捗</h2>
          <span>{Math.round((done / 48) * 100)}% 修了</span>
        </div>
        <div className="stats">
          {stats.map(({ icon: Icon, name, num, unit }) => (
            <div key={name}>
              <span className="statlabel">
                <Icon size={17} />
                {name}
              </span>
              <strong>
                {num} <small>{unit}</small>
              </strong>
            </div>
          ))}
        </div>
      </section>
      <section className="homeSection">
        <div className="sectionHead">
          <h2>トレーニング</h2>
        </div>
        <div className="training">
          {[
            {
              icon: Target,
              name: '戦術問題',
              desc: '局面を読み、狙いの一手を探す',
              to: '/drills',
              c: 'amber',
            },
            {
              icon: Swords,
              name: 'CPU対局',
              desc: 'Stockfish と実戦で腕を試す',
              to: '/play',
              c: 'green',
            },
            {
              icon: Activity,
              name: '棋譜分析',
              desc: '対局を振り返り、候補手を比べる',
              to: '/analysis',
              c: 'blue',
            },
          ].map(({ icon: Icon, ...t }) => (
            <Link to={t.to} className={'train ' + t.c} key={t.to}>
              <span className="iconbox">
                <Icon size={23} strokeWidth={1.6} />
              </span>
              <ArrowUpRight className="corner" size={16} />
              <h3>{t.name}</h3>
              <p>{t.desc}</p>
            </Link>
          ))}
        </div>
      </section>
      {(lastGame || exam || weakness) && (
        <section className="homeSection">
          <div className="sectionHead">
            <h2>最近の学習</h2>
          </div>
          {lastGame && (
            <Link className="rowLink" to={'/analysis/' + lastGame.id}>
              直近の対局　{lastGame.result}
              <span>棋譜を開く →</span>
            </Link>
          )}
          {exam && (
            <Link className="rowLink" to={'/lesson/' + exam.id}>
              第{exam.id / 6}章の試験
              <span>
                {exam.answers.filter(Boolean).length} / {exam.answers.length}{' '}
                問正解 →
              </span>
            </Link>
          )}
          {weakness && (
            <Link className="rowLink" to={'/lesson/' + weakness.lesson}>
              重点復習　{weakness.title}
              <span>関連講義を開く →</span>
            </Link>
          )}
        </section>
      )}
      <section className="homeSection">
        <div className="sectionHead">
          <h2>カリキュラム</h2>
          <Link to="/lessons">
            全48講義を見る <ArrowRight size={15} />
          </Link>
        </div>
        <div className="currRows">
          {chapters.map((c, i) => (
            <Link
              to={'/lessons?chapter=' + (i + 1)}
              className="rowLink"
              key={c}
            >
              <span className="chapterIndex">CH. {number(i + 1)}</span>
              <b>{c}</b>
              <span>
                {
                  progress.filter(
                    (x) => x.complete && Math.floor((x.id - 1) / 6) === i,
                  ).length
                }{' '}
                / 6 講義　›
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
function App() {
  const [light, setLight] = useState(
      () => localStorage.getItem('academy-theme') === 'light',
    ),
    [mobile, setMobile] = useState(false)
  const [failure, setFailure] = useState('')
  useEffect(()=>{
    const report=(event:PromiseRejectionEvent)=>{
      console.error('処理に失敗',String(event.reason))
      setFailure('処理を完了できませんでした。保存先の空き容量を確認し、再試行してください。')
    }
    window.addEventListener('unhandledrejection',report)
    return ()=>window.removeEventListener('unhandledrejection',report)
  },[])
  const route = useLocation()
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    localStorage.setItem('academy-theme', light ? 'light' : 'dark')
  }, [light])
  useEffect(() => {
    setMobile(false)
    window.scrollTo(0, 0)
  }, [route.pathname])
  const section = route.pathname.startsWith('/lesson')
    ? '講義一覧'
    : route.pathname.startsWith('/drill')
      ? '戦術問題'
      : (links.find((l) =>
          l.path === '/'
            ? route.pathname === '/'
            : route.pathname.startsWith(l.path),
        )?.name ?? '設定')
  return (
    <div className={route.pathname.startsWith("/lesson/") || route.pathname.startsWith("/drill/") ? "shell classroom" : "shell"}>
      <a className="skip" href="#content">
        本文へ
      </a>
      <div className="mobileBar">
        <button onClick={() => setMobile(!mobile)} aria-label="メニュー">
          {mobile ? <X /> : <Menu />}
        </button>
        <strong>CHESS ACADEMY</strong>
      </div>
      {mobile && (
        <button
          className="scrim"
          aria-label="閉じる"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? 'sidebar open' : 'sidebar'}>
        <Link to="/" className="brand">
          <span className="brandMark">♞</span>
          <span>
            CHESS<em>ACADEMY</em>
          </span>
        </Link>
        <nav aria-label="メインナビゲーション">
          {links.map(({ icon: Icon, ...l }, i) => (
            <div key={l.path} className={i === 3 || i === 5 ? 'navBreak' : ''}>
              <NavLink
                to={l.path}
                end={l.path === '/'}
                className={({ isActive }) =>
                  isActive || section === l.name ? 'navItem active' : 'navItem'
                }
              >
                <Icon size={19} />
                {l.name}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="sidebarBottom">
          <NavLink to="/settings" className="navItem">
            <SettingsIcon size={18} />
            設定
          </NavLink>
          <div className="local">
            <i />
            ローカル学習環境
          </div>
        </div>
      </aside>
      <main id="content">
        <div className="topline">
          <span>
            <Compass size={15} /> 学習スペース <ChevronRight size={13} />{' '}
            <b>{section}</b>
          </span>
          <span>
            <Shield size={14} /> 個人用
          </span>
        </div>
        <div className="content">
          {failure && <p role="alert">{failure} <button onClick={()=>setFailure('')}>閉じる</button></p>}
          <ScreenBoundary key={route.pathname}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route
                path="/lessons"
                element={<Curriculum key={route.search} />}
              />
              <Route path="/drills" element={<Curriculum drills />} />
              <Route path="/lesson/:id" element={<LessonRoute />} />
              <Route path="/drill/:id" element={<LessonRoute drill />} />
              <Route path="/play" element={<Play />} />
              <Route path="/analysis/:id?" element={<Analysis />} />
              <Route path="/review" element={<ReviewPage />} />
              <Route path="/history" element={<History />} />
              <Route
                path="/settings"
                element={
                  <Settings light={light} toggle={() => setLight(!light)} />
                }
              />
              <Route path="*" element={<Link to="/">ホームに戻る</Link>} />
            </Routes>
          </ScreenBoundary>
        </div>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
