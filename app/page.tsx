"use client";

import {
  Award,
  BarChart3,
  CalendarCheck2,
  ChevronRight,
  CircleUserRound,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  Gem,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Pencil,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  Users,
  X,
  Zap,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { supabase, supabaseConfigured } from "./supabase";

const CAMPAIGN_URL =
  "https://www.tiktok.com/live/reflow/campaign-center?coverUrl=https%3A%2F%2Fp16-webcast-no.tiktokcdn-eu.com%2Fwebcast-no%2Fsub_d1ac9258960e10508e90a238856c248ffdc926aa624dad8ffc4acde2078d9979_1784292650354917~tplv-obj.png&enter_from_merge=live_take_page_campaign_center_new";

type Role = "creator" | "admin";
type View = "dashboard" | "leaderboard" | "incentives" | "campaigns" | "admin";
type SortMetric = "diamonds" | "live_minutes" | "valid_live_days";

type CreatorMetric = {
  id?: number;
  username: string;
  data_period: string;
  creator_id?: string;
  group_name?: string;
  manager?: string;
  diamonds: number;
  live_minutes: number;
  live_duration: string;
  valid_live_days: number;
  live_streams?: number;
  matches?: number;
  avatar_url?: string;
  updated_at?: string;
};

type DailyMetric = {
  id?: number;
  username: string;
  metric_date: string;
  diamonds: number;
  live_minutes: number;
  live_duration: string;
};

type MetricSnapshot = {
  username: string;
  period_start: string;
  period_end: string;
  diamonds: number;
  live_minutes: number;
  valid_live_days: number;
  live_streams: number;
  matches: number;
  source_name: string;
};

type Profile = {
  id?: string;
  username: string;
  display_name?: string;
  role: Role;
};

const INCENTIVE_TIERS = [
  { tier: 1, hours: 40, diamonds: 100_000, days: 15 },
  { tier: 2, hours: 60, diamonds: 250_000, days: 20 },
  { tier: 3, hours: 100, diamonds: 500_000, days: 30 },
] as const;

function tierFor(record: Pick<CreatorMetric, "live_minutes" | "diamonds" | "valid_live_days">) {
  const qualified = [...INCENTIVE_TIERS].reverse().find(
    ({ hours, diamonds, days }) =>
      record.live_minutes >= hours * 60 &&
      record.diamonds >= diamonds &&
      record.valid_live_days >= days,
  );
  return qualified?.tier ?? 0;
}

function tierLabel(record: Pick<CreatorMetric, "live_minutes" | "diamonds" | "valid_live_days">) {
  const tier = tierFor(record);
  return tier ? `Tier ${tier}` : "Working towards Tier 1";
}

const DEMO_CREATORS: CreatorMetric[] = [
  {
    username: "creator.demo",
    data_period: "Current 28-day period",
    diamonds: 24780,
    live_minutes: 2187,
    live_duration: "36h 27m",
    valid_live_days: 14,
    live_streams: 34,
    matches: 82,
    group_name: "Platinum Pulse",
  },
  {
    username: "nightpulse",
    data_period: "Current 28-day period",
    diamonds: 31890,
    live_minutes: 1760,
    live_duration: "29h 20m",
    valid_live_days: 18,
    live_streams: 28,
    matches: 65,
    group_name: "VOID",
  },
  {
    username: "violetlive",
    data_period: "Current 28-day period",
    diamonds: 16550,
    live_minutes: 2435,
    live_duration: "40h 35m",
    valid_live_days: 19,
    live_streams: 42,
    matches: 91,
    group_name: "Platinum Pulse",
  },
  {
    username: "electricnova",
    data_period: "Current 28-day period",
    diamonds: 12180,
    live_minutes: 1324,
    live_duration: "22h 4m",
    valid_live_days: 12,
    live_streams: 22,
    matches: 54,
    group_name: "VOID",
  },
  {
    username: "pulsevision",
    data_period: "Current 28-day period",
    diamonds: 9040,
    live_minutes: 1042,
    live_duration: "17h 22m",
    valid_live_days: 9,
    live_streams: 18,
    matches: 37,
    group_name: "Platinum Pulse",
  },
];

const DEMO_DAILY: DailyMetric[] = Array.from({ length: 12 }, (_, index) => {
  const minutes = [74, 62, 95, 48, 83, 0, 67, 109, 56, 72, 88, 64][index];
  const diamonds = [1250, 890, 3400, 610, 2750, 0, 1920, 4860, 740, 1580, 2210, 1990][index];
  return {
    username: "creator.demo",
    metric_date: `2026-07-${String(index + 1).padStart(2, "0")}`,
    diamonds,
    live_minutes: minutes,
    live_duration: minutesToDuration(minutes),
  };
});

const emptyEdit: CreatorMetric = {
  username: "",
  data_period: "",
  diamonds: 0,
  live_minutes: 0,
  live_duration: "0m",
  valid_live_days: 0,
};

const ADMIN_EMAIL = "admin@login.platinumpulse.app";

function cleanUsername(username: string) {
  return username.trim().replace(/^@/, "").toLowerCase();
}

function avatarFor(record: Pick<CreatorMetric, "username" | "avatar_url">) {
  return record.avatar_url?.trim() || `https://unavatar.io/tiktok/${encodeURIComponent(cleanUsername(record.username))}`;
}

function durationToMinutes(input: unknown) {
  const value = String(input ?? "");
  const hours = Number(value.match(/(\d+)\s*h/i)?.[1] ?? 0);
  const minutes = Number(value.match(/(\d+)\s*m/i)?.[1] ?? 0);
  const seconds = Number(value.match(/(\d+)\s*s/i)?.[1] ?? 0);
  return Math.round(hours * 60 + minutes + seconds / 60);
}

function minutesToDuration(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return hours ? `${hours}h ${mins}m` : `${mins}m`;
}

function number(value: unknown) {
  const parsed = Number(String(value ?? "0").replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateFromSpreadsheet(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const text = String(value ?? "").trim();
  if (!text) return "";
  const british = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (british) return `${british[3]}-${british[2].padStart(2, "0")}-${british[1].padStart(2, "0")}`;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

function periodRange(value: unknown) {
  const text = String(value ?? "").trim();
  const matches = [
    ...text.matchAll(/\b(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/g),
    ...text.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/g),
  ].map((match) => match[1].length === 4
    ? `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`
    : `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`);
  const dates = [...new Set(matches)];
  if (!dates.length) {
    const direct = dateFromSpreadsheet(value);
    return direct ? { start: direct, end: direct } : null;
  }
  return { start: dates[0], end: dates.at(-1)! };
}

function recoverWorksheetRange(sheet: XLSX.WorkSheet) {
  const cellAddresses = Object.keys(sheet).filter((key) => /^[A-Z]+\d+$/.test(key));
  if (!cellAddresses.length) return;
  const decoded = cellAddresses.map((address) => XLSX.utils.decode_cell(address));
  const range = decoded.reduce(
    (current, cell) => ({
      s: { r: Math.min(current.s.r, cell.r), c: Math.min(current.s.c, cell.c) },
      e: { r: Math.max(current.e.r, cell.r), c: Math.max(current.e.c, cell.c) },
    }),
    { s: { r: Number.MAX_SAFE_INTEGER, c: Number.MAX_SAFE_INTEGER }, e: { r: 0, c: 0 } },
  );
  sheet["!ref"] = XLSX.utils.encode_range(range);
}

function rowsFromTikTokSheet(sheet: XLSX.WorkSheet) {
  // TikTok currently writes a broken <dimension ref="A1"> into some exports.
  // SheetJS still reads the cells, but sheet_to_json trusts that incorrect range
  // unless we recover the true bounds from the cell addresses first.
  recoverWorksheetRange(sheet);
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "" });
  const headerIndex = grid.findIndex((row) =>
    row.some((cell) =>
      String(cell)
        .replace(/[\u00a0\u2007\u202f]/g, " ")
        .replace(/[’‘]/g, "'")
        .trim()
        .toLowerCase() === "creator's username",
    ),
  );
  if (headerIndex < 0) return [] as Record<string, unknown>[];
  const headers = grid[headerIndex].map((cell) =>
    String(cell)
      .replace(/[\u00a0\u2007\u202f]/g, " ")
      .replace(/[’‘]/g, "'")
      .trim(),
  );
  return grid.slice(headerIndex + 1).map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index]])),
  );
}

function recordFromSpreadsheet(row: Record<string, unknown>): CreatorMetric | null {
  const username = String(row["Creator's username"] ?? row.username ?? "").trim();
  if (!username) return null;
  const rawDuration = String(row["LIVE duration"] ?? row.live_duration ?? "0m");
  return {
    username,
    creator_id: String(row["Creator ID"] ?? row.creator_id ?? ""),
    data_period: String(row["Data period"] ?? row.data_period ?? ""),
    group_name: String(row.Group ?? row.group_name ?? ""),
    manager: String(row["Creator Network manager"] ?? row.manager ?? ""),
    diamonds: number(row.Diamonds ?? row.diamonds),
    live_duration: rawDuration,
    live_minutes: durationToMinutes(rawDuration),
    valid_live_days: number(row["Valid go LIVE days"] ?? row.valid_live_days),
    live_streams: number(row["LIVE streams"] ?? row.live_streams),
    matches: number(row.Matches ?? row.matches),
    avatar_url: String(row["Profile picture"] ?? row["Profile picture URL"] ?? row.Avatar ?? row.avatar_url ?? "").trim(),
  };
}

function Login({
  onCreatorLogin,
  onAdminLogin,
  onDemo,
  busy,
  error,
}: {
  onCreatorLogin: (username: string) => void;
  onAdminLogin: (password: string) => void;
  onDemo: () => void;
  busy: boolean;
  error: string;
}) {
  const [username, setUsername] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const loginValue = username.trim();
    if (loginValue.toLowerCase() === "ppn777") onAdminLogin(loginValue);
    else onCreatorLogin(loginValue);
  };

  return (
    <main className="login-page">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <section className="login-art" aria-label="Platinum Pulse VOID">
        <div className="login-art-copy">
          <span className="eyebrow"><Zap size={14} /> Creator performance hub</span>
          <h1>Own your hours.<br /><span>Build your pulse.</span></h1>
          <p>One focused place for your LIVE progress, rankings, incentives and active TikTok campaigns.</p>
          <div className="trust-row">
            <span><ShieldCheck size={16} /> Private creator access</span>
            <span><Sparkles size={16} /> Live performance insights</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <img src="/platinum-pulse-void-logo.jpeg" alt="Platinum Pulse VOID Agency" className="login-logo" />
          <div className="login-heading">
            <p className="eyebrow">Welcome back</p>
            <h2>Creator login</h2>
            <p>Enter your TikTok username — no password needed.</p>
          </div>
          <label>
            TikTok username
            <div className="input-wrap"><CircleUserRound size={18} /><input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="@yourusername" required /></div>
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" disabled={busy}>{busy ? "Signing in…" : "Access my dashboard"}<ChevronRight size={18} /></button>
          {!supabaseConfigured && (
            <button className="demo-button" type="button" onClick={onDemo}><Eye size={17} /> Explore creator demo</button>
          )}
          <p className="login-help">Your username must already be on the creator leaderboard.</p>
        </form>
      </section>
    </main>
  );
}

const navigation = [
  { id: "dashboard" as View, label: "My progress", icon: LayoutDashboard },
  { id: "leaderboard" as View, label: "Leaderboard", icon: Trophy },
  { id: "incentives" as View, label: "Incentives", icon: Award },
  { id: "campaigns" as View, label: "Campaigns", icon: Megaphone },
];

function AppShell({
  profile,
  records,
  current,
  setCurrent,
  onLogout,
  children,
}: {
  profile: Profile;
  records: CreatorMetric[];
  current: View;
  setCurrent: (view: View) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const items = profile.role === "admin"
    ? [...navigation, { id: "admin" as View, label: "Admin", icon: ShieldCheck }]
    : navigation;
  const ownRecord = records.find((item) => cleanUsername(item.username) === cleanUsername(profile.username));

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <img src="/platinum-pulse-void-logo.jpeg" alt="" />
          <div><strong>PLATINUM PULSE</strong><span>VOID CREATOR HUB</span></div>
          <button className="close-menu" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X /></button>
        </div>
        <nav>
          {items.map(({ id, label, icon: Icon }) => (
            <button key={id} className={current === id ? "active" : ""} onClick={() => { setCurrent(id); setMobileOpen(false); }}>
              <Icon size={19} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="profile-mini">
            <Avatar record={ownRecord || { username: profile.username }} />
            <div><strong>@{profile.username}</strong><small>{profile.role === "admin" ? "Agency administrator" : records[0]?.group_name || "Creator"}</small></div>
          </div>
          <button className="logout" onClick={onLogout}><LogOut size={18} /> Sign out</button>
        </div>
      </aside>
      {mobileOpen && <button className="menu-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <div className="main-column">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu /></button>
          <div><span className="live-dot" /> Performance updated securely</div>
          <button className="avatar-button" onClick={() => setCurrent("dashboard")}><Avatar record={ownRecord || { username: profile.username }} /></button>
        </header>
        <main className="content">{children}</main>
        <nav className="mobile-tabs" aria-label="Main navigation">
          {items.slice(0, 5).map(({ id, label, icon: Icon }) => (
            <button key={id} className={current === id ? "active" : ""} onClick={() => setCurrent(id)}><Icon /><span>{label.split(" ")[0]}</span></button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function Avatar({ record }: { record: Pick<CreatorMetric, "username" | "avatar_url"> }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="avatar-fallback">{record.username.slice(0, 2).toUpperCase()}</span>;
  return <img className="creator-photo" src={avatarFor(record)} alt={`@${record.username}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function StatCard({ icon: Icon, label, value, note, tone }: { icon: typeof Gem; label: string; value: string; note: string; tone: string }) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-icon"><Icon /></div>
      <div><p>{label}</p><strong>{value}</strong><span>{note}</span></div>
    </article>
  );
}

function Dashboard({ profile, record, dailyRecords }: { profile: Profile; record: CreatorMetric; dailyRecords: DailyMetric[] }) {
  const today = new Date();
  const availableMonths = [...new Set(dailyRecords.map((item) => item.metric_date.slice(0, 7)))].sort().reverse();
  const defaultMonth = availableMonths[0] || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const effectiveMonth = availableMonths.length && !availableMonths.includes(selectedMonth) ? defaultMonth : selectedMonth;
  const [year, month] = effectiveMonth.split("-").map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const dailyByDate = new Map(dailyRecords.map((item) => [item.metric_date, item]));
  const calendarDays = Array.from({ length: daysInMonth }, (_, index) => {
    const date = `${effectiveMonth}-${String(index + 1).padStart(2, "0")}`;
    return { day: index + 1, data: dailyByDate.get(date) };
  });
  const currentTier = tierFor(record);
  const nextTier = INCENTIVE_TIERS.find(({ tier }) => tier > currentTier);
  const target = nextTier || INCENTIVE_TIERS[INCENTIVE_TIERS.length - 1];
  const goals = [
    { label: "LIVE hours", value: record.live_minutes / 60, goal: target.hours, display: record.live_duration, color: "blue" },
    { label: "Diamonds", value: record.diamonds, goal: target.diamonds, display: record.diamonds.toLocaleString(), color: "violet" },
    { label: "Valid LIVE days", value: record.valid_live_days, goal: target.days, display: `${record.valid_live_days} days`, color: "cyan" },
  ];
  return (
    <>
      <section className="page-heading">
        <div><p className="eyebrow">Creator overview</p><h1>Your pulse, @{profile.username}</h1><p>Here’s how your current reporting period is shaping up.</p></div>
        <div className="heading-pills"><span className="tier-pill"><Trophy size={16} /> {tierLabel(record)}</span><span className="period-pill"><CalendarCheck2 size={16} /> {record.data_period || "Current data period"}</span></div>
      </section>
      <section className="stats-grid">
        <StatCard icon={BarChart3} label="LIVE hours" value={record.live_duration} note={`${record.live_streams || 0} streams`} tone="blue" />
        <StatCard icon={Gem} label="Diamonds" value={record.diamonds.toLocaleString()} note="Total earned this period" tone="violet" />
        <StatCard icon={CalendarCheck2} label="Valid LIVE days" value={String(record.valid_live_days)} note="Consistency builds momentum" tone="cyan" />
      </section>
      <section className="dashboard-grid">
        <article className="panel progress-panel">
          <div className="panel-heading"><div><p className="eyebrow">{currentTier ? `Tier ${currentTier} achieved` : "Your next tier"}</p><h2>{nextTier ? `Progress towards Tier ${nextTier.tier}` : "Tier 3 complete"}</h2></div><BarChart3 /></div>
          <div className="progress-chart">
            {goals.map((goal) => {
              const width = Math.min(100, Math.round((goal.value / goal.goal) * 100));
              return (
                <div className="progress-row" key={goal.label}>
                  <div><span>{goal.label}</span><strong>{goal.display}</strong></div>
                  <div className="progress-track"><i className={goal.color} style={{ width: `${width}%` }} /></div>
                  <small>{width}% of {nextTier ? `Tier ${nextTier.tier}` : "top tier"} requirement</small>
                </div>
              );
            })}
          </div>
        </article>
        <article className="panel focus-card">
          <span className="focus-orb"><Zap /></span>
          <p className="eyebrow">Next best move</p>
          <h2>Turn consistency into momentum.</h2>
          <p>Going LIVE for at least one focused hour is the simplest way to build valid days, audience trust and long-term growth.</p>
          <div className="mini-metrics"><span><b>{record.matches || 0}</b> matches</span><span><b>{record.live_streams || 0}</b> streams</span></div>
        </article>
      </section>
      <section className="panel daily-panel">
        <div className="panel-heading daily-heading">
          <div><p className="eyebrow">Daily breakdown</p><h2>Hours and diamonds by day</h2><p>See exactly what you achieved on every day of the month.</p></div>
          <label className="month-picker">
            <span>Month</span>
            <select value={effectiveMonth} onChange={(event) => setSelectedMonth(event.target.value)}>
              {(availableMonths.length ? availableMonths : [defaultMonth]).map((value) => (
                <option key={value} value={value}>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(`${value}-01T12:00:00`))}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="daily-month-label"><CalendarCheck2 size={16} /> {monthLabel}</div>
        <div className="daily-grid">
          {calendarDays.map(({ day, data }) => (
            <article className={`daily-card ${data ? "has-data" : ""}`} key={day}>
              <strong>{day}</strong>
              <span><Gem size={15} /> {data ? data.diamonds.toLocaleString() : "—"}</span>
              <span><BarChart3 size={15} /> {data ? data.live_duration : "—"}</span>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function Leaderboard({ records, currentUsername }: { records: CreatorMetric[]; currentUsername: string }) {
  const [sort, setSort] = useState<SortMetric>("diamonds");
  const [query, setQuery] = useState("");
  const sorted = useMemo(
    () => [...records].filter((item) => item.username.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b[sort] - a[sort]),
    [records, sort, query],
  );
  const metricLabel = sort === "live_minutes" ? "LIVE time" : sort === "valid_live_days" ? "Valid days" : "Diamonds";
  const displayMetric = (record: CreatorMetric) => sort === "live_minutes" ? record.live_duration : sort === "valid_live_days" ? `${record.valid_live_days} days` : record.diamonds.toLocaleString();
  return (
    <>
      <section className="page-heading"><div><p className="eyebrow">Agency rankings</p><h1>Leaderboard</h1><p>See who is setting the pace across Platinum Pulse and VOID.</p></div></section>
      <section className="leader-controls">
        <div className="segmented">
          <button className={sort === "diamonds" ? "active" : ""} onClick={() => setSort("diamonds")}><Gem /> Diamonds</button>
          <button className={sort === "live_minutes" ? "active" : ""} onClick={() => setSort("live_minutes")}><BarChart3 /> LIVE hours</button>
          <button className={sort === "valid_live_days" ? "active" : ""} onClick={() => setSort("valid_live_days")}><CalendarCheck2 /> Valid days</button>
        </div>
        <div className="search-box"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search creators" /></div>
      </section>
      <section className="podium">
        {sorted.slice(0, 3).map((record, index) => (
          <article key={record.username} className={`podium-card place-${index + 1}`}>
            <span className="rank-badge">{index + 1}</span><div className="creator-avatar"><Avatar record={record} /></div>
            <strong>@{record.username}</strong><small>{record.group_name || "Creator"} · {tierLabel(record)}</small><b>{displayMetric(record)}</b><em>{metricLabel}</em>
          </article>
        ))}
      </section>
      <section className="panel table-panel">
        <div className="leader-table">
          <div className="table-head"><span>Rank</span><span>Creator</span><span>LIVE hours</span><span>Diamonds</span><span>Valid days</span></div>
          {sorted.map((record, index) => (
            <div className={`table-row ${record.username === currentUsername ? "is-you" : ""}`} key={record.username}>
              <span className="rank-number">#{index + 1}</span>
              <span className="creator-cell"><i><Avatar record={record} /></i><span><b>@{record.username}</b><small>{record.username === currentUsername ? `You · ${tierLabel(record)}` : `${record.group_name || "Creator"} · ${tierLabel(record)}`}</small></span></span>
              <span><b>{record.live_duration}</b><small>LIVE time</small></span>
              <span><b>{record.diamonds.toLocaleString()}</b><small>Diamonds</small></span>
              <span><b>{record.valid_live_days}</b><small>Valid days</small></span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Incentives() {
  return (
    <>
      <section className="page-heading"><div><p className="eyebrow">How rewards work</p><h1>Three clear incentive tiers</h1><p>Your tier is calculated automatically from the same performance shown in your private panel and on the leaderboards.</p></div></section>
      <section className="incentive-hero panel">
        <div><span className="eyebrow">The important bit</span><h2>You must meet all three requirements.</h2><p>Hours, diamonds and valid LIVE days work together. Reaching only one or two targets does not unlock a tier. Tier 1 starts at 40 LIVE hours, 100K diamonds and 15 valid LIVE days.</p></div>
        <div className="formula"><span><BarChart3 /> LIVE hours</span><b>+</b><span><CalendarCheck2 /> Valid days</span><b>+</b><span><Gem /> Diamonds</span><b>=</b><strong><Trophy /> Your tier</strong></div>
      </section>
      <section className="incentive-grid">
        <article className="panel incentive-card"><span className="incentive-icon"><Zap /></span><p className="eyebrow">Tier 1</p><h2>Build the foundation</h2><p>Reach at least 40 LIVE hours, 100K diamonds and 15 valid LIVE days in the same incentive period.</p></article>
        <article className="panel incentive-card"><span className="incentive-icon"><Trophy /></span><p className="eyebrow">Tier 2</p><h2>Push your momentum</h2><p>Reach at least 60 LIVE hours, 250K diamonds and 20 valid LIVE days in the same incentive period.</p></article>
        <article className="panel incentive-card"><span className="incentive-icon"><Gem /></span><p className="eyebrow">Tier 3</p><h2>Hit the top tier</h2><p>Reach at least 100 LIVE hours, 500K diamonds and 30 valid LIVE days in the same incentive period.</p></article>
      </section>
      <p className="fine-print">Specific reward amounts and qualification dates are confirmed by agency management for each incentive period.</p>
    </>
  );
}

function Campaigns() {
  return (
    <>
      <section className="page-heading"><div><p className="eyebrow">TikTok LIVE opportunities</p><h1>Campaign centre</h1><p>Find active TikTok campaigns, check eligibility and join the opportunities that fit your content.</p></div></section>
      <section className="campaign-hero panel">
        <div className="campaign-copy"><span className="campaign-badge"><Megaphone /> Official TikTok destination</span><h2>Your next opportunity could already be live.</h2><p>The TikTok Campaign Centre opens securely in a new tab, where you can view current activities and any account-specific requirements.</p><a href={CAMPAIGN_URL} target="_blank" rel="noreferrer">Open TikTok Campaign Centre <ExternalLink /></a></div>
        <div className="campaign-visual"><div className="phone-card"><span className="phone-glow" /><Megaphone /><small>CAMPAIGN CENTRE</small><strong>Discover.<br />Join.<br />Grow.</strong><i><Gem /> LIVE rewards</i></div></div>
      </section>
      <section className="campaign-steps">
        <article><span>01</span><div><h3>Open the centre</h3><p>Use the official link above while signed into the correct TikTok account.</p></div></article>
        <article><span>02</span><div><h3>Check the requirements</h3><p>Read the dates, LIVE goals and eligibility details before joining.</p></div></article>
        <article><span>03</span><div><h3>Track your progress</h3><p>Return here to keep your agency performance goals visible.</p></div></article>
      </section>
    </>
  );
}

function Admin({
  records,
  dailyRecords,
  refresh,
  configured,
}: {
  records: CreatorMetric[];
  dailyRecords: DailyMetric[];
  refresh: () => Promise<void>;
  configured: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [clearing, setClearing] = useState(false);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<CreatorMetric | null>(null);
  const totals = records.reduce((acc, item) => ({ diamonds: acc.diamonds + item.diamonds, minutes: acc.minutes + item.live_minutes, days: acc.days + item.valid_live_days }), { diamonds: 0, minutes: 0, days: 0 });
  const filtered = records.filter((item) => item.username.toLowerCase().includes(query.toLowerCase()));

  const importFile = async (file: File) => {
    setMessage("Reading creator data…");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const creatorSheetName = workbook.SheetNames.find((name) => name.toLowerCase().includes("creator")) || workbook.SheetNames[0];
    const rows = rowsFromTikTokSheet(workbook.Sheets[creatorSheetName]);
    let parsed = (rows.map(recordFromSpreadsheet).filter(Boolean) as CreatorMetric[])
      .filter((item) => cleanUsername(item.username) !== "ppn777");
    if (!parsed.length) return setMessage("No creator rows were found. Check the spreadsheet headers.");
    if (!supabase) return setMessage(`Preview checked ${parsed.length} rows. Connect Supabase to save them globally.`);

    const ranges = rows
      .map((row) => periodRange(row["Data period"] ?? row.data_period))
      .filter(Boolean) as { start: string; end: string }[];
    const range = ranges[0];
    if (!range) return setMessage("The creator rows were found, but TikTok's Data period could not be read.");
    const periodLabel = `${range.start} ~ ${range.end}`;
    parsed = parsed.map((item) => ({
      ...item,
      username: cleanUsername(item.username),
      data_period: periodLabel,
    }));

    const currentSnapshots: MetricSnapshot[] = parsed.map((item) => ({
      username: cleanUsername(item.username),
      period_start: range.start,
      period_end: range.end,
      diamonds: item.diamonds,
      live_minutes: item.live_minutes,
      valid_live_days: item.valid_live_days,
      live_streams: item.live_streams || 0,
      matches: item.matches || 0,
      source_name: file.name,
    }));

    const directDaily = range.start === range.end;
    const { error: replacePeriodError } = await supabase
      .from("creator_metric_snapshots")
      .delete()
      .eq("period_start", range.start)
      .eq("period_end", range.end);
    if (replacePeriodError) {
      return setMessage(`The existing copy of this report period could not be updated: ${replacePeriodError.message}`);
    }
    const { error: snapshotError } = await supabase
      .from("creator_metric_snapshots")
      .insert(currentSnapshots);
    if (snapshotError) return setMessage(`Could not stack this upload: ${snapshotError.message}`);

    let dailyParsed: DailyMetric[] = [];
    if (directDaily) {
      dailyParsed = currentSnapshots.map((current) => ({
        username: current.username,
        metric_date: current.period_end,
        live_minutes: current.live_minutes,
        live_duration: minutesToDuration(current.live_minutes),
        diamonds: current.diamonds,
      }));
    } else {
      // Rebuild every possible daily difference for this baseline after each
      // upload. This makes uploads order-independent and means correcting or
      // replacing an older report also recalculates every later affected day.
      const { data: stackedData, error: stackedError } = await supabase
        .from("creator_metric_snapshots")
        .select("*")
        .eq("period_start", range.start)
        .order("period_end", { ascending: true });
      if (stackedError) return setMessage(`Upload was stacked, but comparisons failed: ${stackedError.message}`);

      const snapshotsByUsername = new Map<string, MetricSnapshot[]>();
      for (const snapshot of (stackedData || []) as MetricSnapshot[]) {
        const username = cleanUsername(snapshot.username);
        const list = snapshotsByUsername.get(username) || [];
        list.push(snapshot);
        snapshotsByUsername.set(username, list);
      }
      for (const [username, snapshots] of snapshotsByUsername) {
        snapshots.sort((a, b) => a.period_end.localeCompare(b.period_end));
        for (let index = 1; index < snapshots.length; index += 1) {
          const previous = snapshots[index - 1];
          const current = snapshots[index];
          const liveMinutes = Math.max(0, current.live_minutes - previous.live_minutes);
          const diamonds = Math.max(0, current.diamonds - previous.diamonds);
          dailyParsed.push({
            username,
            metric_date: current.period_end,
            live_minutes: liveMinutes,
            live_duration: minutesToDuration(liveMinutes),
            diamonds,
          });
        }
      }
    }

    const usernames = parsed.map((item) => item.username);
    const { data: existingTotals, error: existingTotalsError } = await supabase
      .from("creator_metrics")
      .select("*")
      .in("username", usernames);
    if (existingTotalsError) {
      return setMessage(`Upload was stacked, but existing totals could not be checked: ${existingTotalsError.message}`);
    }
    const existingByUsername = new Map(
      ((existingTotals || []) as CreatorMetric[]).map((item) => [cleanUsername(item.username), item]),
    );
    const latestTotals = parsed.filter((item) => {
      const existing = existingByUsername.get(item.username);
      if (!existing) return true;
      const existingRange = periodRange(existing.data_period);
      return !existingRange || range.end >= existingRange.end;
    });

    const { error: creatorError } = latestTotals.length
      ? await supabase.from("creator_metrics").upsert(latestTotals, { onConflict: "username" })
      : { error: null };
    if (creatorError) return setMessage(`Upload was stacked, but leaderboard totals failed: ${creatorError.message}`);

    if (dailyParsed.length) {
      const calculatedDates = [...new Set(dailyParsed.map((item) => item.metric_date))].sort();
      const { error: clearCalculatedError } = await supabase
        .from("creator_daily_metrics")
        .delete()
        .in("metric_date", calculatedDates);
      if (clearCalculatedError) {
        return setMessage(`Uploads were stacked, but old daily calculations could not be refreshed: ${clearCalculatedError.message}`);
      }
      const { error: dailyError } = await supabase
        .from("creator_daily_metrics")
        .upsert(dailyParsed, { onConflict: "username,metric_date" });
      if (dailyError) return setMessage(`Upload was stacked, but daily boxes failed: ${dailyError.message}`);
      setMessage(
        `${parsed.length} creators stacked. ${dailyParsed.length} daily boxes calculated across ${calculatedDates.length} day${calculatedDates.length === 1 ? "" : "s"} (${calculatedDates.join(", ")}).`,
      );
    } else {
      setMessage(`${parsed.length} creators saved as the first baseline for ${range.start} to ${range.end}. Import the next updated TikTok export and the hub will calculate that new day's figures.`);
    }
    await refresh();
    if (inputRef.current) inputRef.current.value = "";
  };

  const clearData = async () => {
    if (!supabase) return setMessage("Connect Supabase before clearing data.");
    const confirmed = window.confirm(
      "Clear all creator totals, daily boxes and stacked uploads? This cannot be undone. Your admin login and database setup will stay in place.",
    );
    if (!confirmed) return;
    setClearing(true);
    setMessage("Clearing creator data and stacked uploads…");
    const { error: snapshotError } = await supabase
      .from("creator_metric_snapshots")
      .delete()
      .neq("id", 0);
    if (snapshotError) {
      setClearing(false);
      return setMessage(snapshotError.message);
    }
    const { error: dailyError } = await supabase
      .from("creator_daily_metrics")
      .delete()
      .neq("id", 0);
    if (dailyError) {
      setClearing(false);
      return setMessage(dailyError.message);
    }
    const { error: creatorError } = await supabase
      .from("creator_metrics")
      .delete()
      .neq("id", 0);
    setClearing(false);
    if (creatorError) return setMessage(creatorError.message);
    setEditing(null);
    setMessage("All creator totals, daily boxes and stacked uploads have been cleared. Your admin login is unchanged.");
    await refresh();
  };

  const exportFile = () => {
    const rows = records.map((item) => ({
      "Creator's username": item.username,
      "Data period": item.data_period,
      Diamonds: item.diamonds,
      "LIVE duration": item.live_duration,
      "Valid go LIVE days": item.valid_live_days,
      "LIVE streams": item.live_streams || 0,
      Matches: item.matches || 0,
      Group: item.group_name || "",
      "Creator Network manager": item.manager || "",
      "Profile picture URL": item.avatar_url || "",
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Creator data");
    XLSX.writeFile(book, `platinum-pulse-void-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || !supabase) return setMessage("Connect Supabase to save global changes.");
    const payload = { ...editing, live_duration: minutesToDuration(editing.live_minutes) };
    const { error } = await supabase.from("creator_metrics").upsert(payload, { onConflict: "username" });
    if (error) return setMessage(error.message);
    setEditing(null);
    setMessage(`@${payload.username} updated.`);
    await refresh();
  };

  return (
    <>
      <section className="page-heading"><div><p className="eyebrow">Secure controls</p><h1>Agency admin</h1><p>Import, review, correct and export creator performance from one place.</p></div><span className={`connection-pill ${configured ? "connected" : ""}`}><i />{configured ? "Supabase connected" : "Setup required"}</span></section>
      <section className="stats-grid admin-stats">
        <StatCard icon={Users} label="Creators" value={records.length.toLocaleString()} note="Tracked accounts" tone="blue" />
        <StatCard icon={Gem} label="Total diamonds" value={totals.diamonds.toLocaleString()} note="Across current data" tone="violet" />
        <StatCard icon={BarChart3} label="Total LIVE time" value={minutesToDuration(totals.minutes)} note={`${totals.days.toLocaleString()} valid days`} tone="cyan" />
      </section>
      <section className="admin-actions panel">
        <div><p className="eyebrow">Data centre</p><h2>Stack TikTok Creator Data uploads</h2><p>Every export is kept. The first upload is the baseline; each newer export is compared with the previous one to calculate the latest day&apos;s LIVE time and diamonds.</p></div>
        <div className="action-buttons">
          <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => event.target.files?.[0] && importFile(event.target.files[0])} />
          <button className="primary-button" onClick={() => inputRef.current?.click()}><Upload /> Import creator data</button>
          <button className="secondary-button" onClick={exportFile}><Download /> Export current data</button>
          <button className="danger-button" onClick={clearData} disabled={clearing}><Eraser /> {clearing ? "Clearing…" : "Clear data"}</button>
        </div>
      </section>
      <p className="daily-import-help">Keep the same start date in TikTok and extend the end date by one day for each export. Uploads stack and stay saved until you press <b>Clear data</b>. There are currently {dailyRecords.length.toLocaleString()} calculated daily rows.</p>
      {message && <div className="admin-message"><ShieldCheck />{message}</div>}
      {editing && (
        <form className="edit-panel panel" onSubmit={saveEdit}>
          <div><p className="eyebrow">Quick edit</p><h2>@{editing.username}</h2></div>
          <label>Diamonds<input type="number" value={editing.diamonds} onChange={(e) => setEditing({ ...editing, diamonds: number(e.target.value) })} /></label>
          <label>LIVE minutes<input type="number" value={editing.live_minutes} onChange={(e) => setEditing({ ...editing, live_minutes: number(e.target.value) })} /></label>
          <label>Valid days<input type="number" value={editing.valid_live_days} onChange={(e) => setEditing({ ...editing, valid_live_days: number(e.target.value) })} /></label>
          <label>Profile picture URL<input type="url" value={editing.avatar_url || ""} onChange={(e) => setEditing({ ...editing, avatar_url: e.target.value })} placeholder="Optional override" /></label>
          <button className="primary-button">Save update</button><button type="button" className="icon-button" onClick={() => setEditing(null)}><X /></button>
        </form>
      )}
      <section className="panel table-panel admin-table-panel">
        <div className="admin-table-top"><div><h2>Creator records</h2><p>{filtered.length} visible records</p></div><div className="search-box"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search usernames" /></div></div>
        <div className="admin-list">
          <div className="admin-list-head"><span>Creator</span><span>LIVE time</span><span>Diamonds</span><span>Valid days</span><span /></div>
          {filtered.map((item) => (
            <div className="admin-list-row" key={item.username}><span className="creator-cell"><i><Avatar record={item} /></i><span><b>@{item.username}</b><small>{item.group_name || "No group"}</small></span></span><span>{item.live_duration}</span><span>{item.diamonds.toLocaleString()}</span><span>{item.valid_live_days}</span><button className="icon-button" onClick={() => setEditing({ ...item })} aria-label={`Edit ${item.username}`}><Pencil /></button></div>
          ))}
        </div>
      </section>
    </>
  );
}

export default function Home() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [records, setRecords] = useState<CreatorMetric[]>([]);
  const [dailyRecords, setDailyRecords] = useState<DailyMetric[]>([]);
  const [current, setCurrent] = useState<View>("dashboard");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadData = async (nextProfile = profile) => {
    if (!supabase || !nextProfile) return;
    const [{ data, error: loadError }, { data: dailyData, error: dailyError }] = await Promise.all([
      supabase.from("creator_metrics").select("*").order("diamonds", { ascending: false }),
      supabase.from("creator_daily_metrics").select("*").order("metric_date", { ascending: true }),
    ]);
    if (loadError) setError(loadError.message);
    else setRecords((data || []) as CreatorMetric[]);
    if (dailyError) setError(dailyError.message);
    else setDailyRecords((dailyData || []) as DailyMetric[]);
  };

  const creatorLogin = async (username: string, restoring = false) => {
    setError("");
    if (!supabase) return setError("The global database is not connected yet. Use the demo to preview the hub.");
    setBusy(true);
    const cleaned = cleanUsername(username);
    const { data, error: loadError } = await supabase
      .from("creator_metrics")
      .select("*")
      .order("diamonds", { ascending: false });
    const creatorRecords = (data || []) as CreatorMetric[];
    const match = creatorRecords.find((item) => cleanUsername(item.username) === cleaned);
    if (loadError || !match) {
      setBusy(false);
      if (restoring) window.localStorage.removeItem("ppv_creator");
      return setError("That creator username is not on the leaderboard yet.");
    }
    const { data: creatorDaily, error: dailyLoadError } = await supabase
      .from("creator_daily_metrics")
      .select("*")
      .eq("username", cleanUsername(match.username))
      .order("metric_date", { ascending: true });
    if (dailyLoadError) {
      setBusy(false);
      return setError(`Your totals loaded, but the daily boxes could not load: ${dailyLoadError.message}`);
    }
    const next: Profile = { username: match.username, display_name: match.username, role: "creator" };
    window.localStorage.setItem("ppv_creator", match.username);
    setRecords(creatorRecords);
    setDailyRecords((creatorDaily || []) as DailyMetric[]);
    setProfile(next);
    setCurrent("dashboard");
    setBusy(false);
  };

  const adminLogin = async (password: string) => {
    setError("");
    if (!supabase) return setError("The global database is not connected yet. Use the admin demo to preview it.");
    setBusy(true);
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
    if (signInError || !data.user) {
      setBusy(false);
      return setError("That admin password is incorrect.");
    }
    const next: Profile = { username: "agency-controls", display_name: "Agency Controls", role: "admin" };
    window.localStorage.removeItem("ppv_creator");
    setProfile(next);
    setCurrent("admin");
    await loadData(next);
    setBusy(false);
  };

  const demo = () => {
    setProfile({ username: "creator.demo", display_name: "Demo Creator", role: "creator" });
    setRecords(DEMO_CREATORS);
    setDailyRecords(DEMO_DAILY);
    setCurrent("dashboard");
  };

  const logout = async () => {
    if (supabase) await supabase.auth.signOut();
    window.localStorage.removeItem("ppv_creator");
    setProfile(null);
    setRecords([]);
    setDailyRecords([]);
    setCurrent("dashboard");
  };

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: found } = await supabase!.from("profiles").select("*").eq("id", data.session.user.id).single();
      if (found) {
        const next = found as Profile;
        setProfile(next);
        await loadData(next);
      }
    });
    const savedCreator = window.localStorage.getItem("ppv_creator");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedCreator) void creatorLogin(savedCreator, true);
    // Login restoration only runs once when the app first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return <Login onCreatorLogin={creatorLogin} onAdminLogin={adminLogin} onDemo={demo} busy={busy} error={error} />;

  const currentRecord = records.find((item) => item.username === profile.username) || records[0] || emptyEdit;
  return (
    <AppShell profile={profile} records={records} current={current} setCurrent={setCurrent} onLogout={logout}>
      {current === "dashboard" && <Dashboard profile={profile} record={currentRecord} dailyRecords={dailyRecords.filter((item) => cleanUsername(item.username) === cleanUsername(profile.username))} />}
      {current === "leaderboard" && <Leaderboard records={records} currentUsername={profile.username} />}
      {current === "incentives" && <Incentives />}
      {current === "campaigns" && <Campaigns />}
      {current === "admin" && profile.role === "admin" && <Admin records={records} dailyRecords={dailyRecords} refresh={() => loadData(profile)} configured={supabaseConfigured} />}
    </AppShell>
  );
}
