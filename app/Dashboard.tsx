"use client";

import {
  AlertTriangle, Archive, ArrowDown, ArrowRight, ArrowUp, Bell, CalendarDays, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleDot, Clock3, Download, Inbox,
  LayoutDashboard, Link2, ListFilter, Loader2, MoreHorizontal, Paperclip,
  Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, Upload, UserRound,
  X, Zap,
} from "lucide-react";
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Attachment = { key: string; name: string; size: number; type: string; url: string };
type Issue = {
  id: number; type: "badcase" | "需求"; title: string; description: string;
  project: string; projectId: number; priority: "P0" | "P1" | "P2"; submitter: string;
  submitterId: number; submittedAt: string; assignees: string[]; assigneeIds: number[];
  ddl: string; status: "待分配" | "开发中" | "已完成"; progress: number;
  progressText: string; attachments: Attachment[]; updatedAt: string;
};
type Comment = { id: number; issueId: number; author: string; authorId: number; content: string; createdAt: string };
type Activity = { id: number; issueId: number; author: string; actorId: number; action: string; createdAt: string };
type View = "overview" | "issues" | "mine";

type UserOption = { id: number; displayName: string };
type ProjectOption = { id: number; name: string };
type CurrentUser = { id: number; accountId: string; displayName: string } | null;

const STATUSES: Issue["status"][] = ["待分配", "开发中", "已完成"];
const PRIORITIES: Issue["priority"][] = ["P0", "P1", "P2"];

function fmtDate(value?: string | null, withTime = false) {
  if (!value) return "未设置";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
  return new Intl.DateTimeFormat("zh-CN", withTime
    ? { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }
    : { month: "2-digit", day: "2-digit" }).format(date).replace(/\//g, "-");
}

function isOverdue(issue: Issue) {
  if (!issue.ddl || issue.progress === 100) return false;
  return new Date(`${issue.ddl}T23:59:59+08:00`).getTime() < Date.now();
}

function statusFromProgress(progress: number): Issue["status"] {
  if (progress <= 0) return "待分配";
  if (progress >= 100) return "已完成";
  return "开发中";
}

function StatusPill({ status }: { status: Issue["status"] }) {
  return <span className={`status status-${status}`}>{status}</span>;
}

function PriorityPill({ priority }: { priority: Issue["priority"] }) {
  return <span className={`priority priority-${priority}`}>{priority}</span>;
}

function remainingLabel(issue: Issue) {
  if (!issue.ddl) return "未设置";
  if (issue.progress === 100) return "已完成";
  const [year, month, day] = issue.ddl.split("-").map(Number);
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "超时";
  if (days === 0) return "今天到期";
  return `剩余 ${days} 天`;
}

function DdlDisplay({ issue }: { issue: Issue }) {
  const label = remainingLabel(issue);
  return <span className={`ddl-display ${label === "超时" ? "is-timeout" : ""}`}>
    <b>{fmtDate(issue.ddl)}</b>
    {issue.ddl && <small>{label}</small>}
  </span>;
}

function PersonNames({ names, empty = "待分配" }: { names: string[]; empty?: string }) {
  const text = names.length ? names.join("、") : empty;
  return <span className="person-names" tabIndex={0}>
    <span className="person-name">{text}</span>
    <span className="person-hover-card" role="tooltip">{text}</span>
  </span>;
}

async function resolveLinkTitle(url: string) {
  try {
    const response = await fetch("/api/link-preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (response.ok) {
      const data = await response.json();
      if (data.title) return String(data.title);
    }
  } catch {}
  try { return new URL(url).hostname.includes("km.sankuai.com") ? "学城链接" : new URL(url).hostname; } catch { return "链接"; }
}

function AttachmentName({ file }: { file: Attachment }) {
  const [title, setTitle] = useState(file.name);
  useEffect(() => {
    if (file.type !== "link" || (file.name && file.name !== "学城链接")) return;
    let active = true;
    resolveLinkTitle(file.url).then((resolved) => active && setTitle(resolved));
    return () => { active = false; };
  }, [file.name, file.type, file.url]);
  return <b>{title}</b>;
}

function DatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const valueDate = value ? new Date(`${value}T00:00:00`) : new Date();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => new Date(valueDate.getFullYear(), valueDate.getMonth(), 1));
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (value) {
      const date = new Date(`${value}T00:00:00`);
      setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [value]);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const dayCount = new Date(year, month + 1, 0).getDate();
  const format = (day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const today = new Date();
  const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return <div className={`date-picker ${open ? "open" : ""}`} ref={rootRef}>
    <button type="button" className="date-picker-trigger" onClick={() => setOpen((current) => !current)}>
      <span className={value ? "" : "placeholder"}>{value || "选择日期"}</span><CalendarDays />
    </button>
    {open && <div className="date-picker-popover">
      <div className="calendar-head">
        <button type="button" onClick={() => setCursor(new Date(year, month - 1, 1))} aria-label="上个月"><ChevronLeft /></button>
        <strong>{year} 年 {month + 1} 月</strong>
        <button type="button" onClick={() => setCursor(new Date(year, month + 1, 1))} aria-label="下个月"><ChevronRight /></button>
      </div>
      <div className="calendar-week">{["日", "一", "二", "三", "四", "五", "六"].map((day) => <span key={day}>{day}</span>)}</div>
      <div className="calendar-days">
        {Array.from({ length: firstWeekday }).map((_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: dayCount }, (_, index) => index + 1).map((day) => {
          const dayValue = format(day);
          return <button type="button" key={day} className={`${value === dayValue ? "selected" : ""} ${todayValue === dayValue ? "today" : ""}`} onClick={() => { onChange(dayValue); setOpen(false); }}>{day}</button>;
        })}
      </div>
      <div className="calendar-foot"><button type="button" onClick={() => { onChange(""); setOpen(false); }}>清除</button><button type="button" onClick={() => { onChange(todayValue); setOpen(false); }}>今天</button></div>
    </div>}
  </div>;
}

function Empty({ text }: { text: string }) {
  return <div className="empty"><Inbox size={28} /><strong>{text}</strong><span>调整筛选条件或新建一条记录</span></div>;
}

export default function Dashboard() {
  const [view, setView] = useState<View>("overview");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<string[]>([]);
  const [priorities, setPriorities] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [proposers, setProposers] = useState<string[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [asideWidth, setAsideWidth] = useState(200);
  const [toast, setToast] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  // Check authentication on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.authenticated) {
          setCurrentUser({ id: data.user.id, accountId: data.user.accountId, displayName: data.user.displayName });
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });
    return () => { active = false; };
  }, []);

  const fetchData = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true);
    try {
      const [issuesRes, usersRes, projectsRes] = await Promise.all([
        fetch("/api/issues", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
      ]);
      if (!issuesRes.ok) throw new Error();
      const data = await issuesRes.json();
      setIssues(data.issues);
      setComments(data.comments);
      setActivities(data.activities);
      setSelected((current) => current ? data.issues.find((item: Issue) => item.id === current.id) ?? null : null);
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUserOptions(usersData.users || []);
      }
      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setProjectOptions(projectsData.projects || []);
      }
    } catch {
      setToast("数据加载失败，请稍后重试");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authChecked || !currentUser) return;
    fetchData();
    const timer = window.setInterval(() => fetchData(true), 60_000);
    return () => window.clearInterval(timer);
  }, [fetchData, authChecked, currentUser]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const projectNames = useMemo(() => projectOptions.map((p) => p.name), [projectOptions]);
  const userNames = useMemo(() => userOptions.map((u) => u.displayName), [userOptions]);

  const filtered = useMemo(() => issues.filter((issue) => {
    const mine = view !== "mine" || (issue.assignees.includes(currentUser?.displayName || "") && issue.progress < 100);
    const query = `${issue.title}${issue.description}${issue.id}`.toLowerCase();
    return mine
      && (!search || query.includes(search.toLowerCase()))
      && (!projects.length || projects.includes(issue.project))
      && (!priorities.length || priorities.includes(issue.priority))
      && (!types.length || types.includes(issue.type))
      && (!assignees.length || issue.assignees.some((name) => assignees.includes(name)))
      && (!proposers.length || proposers.includes(issue.submitter));
  }), [issues, view, search, projects, priorities, types, assignees, proposers, currentUser]);

  const active = issues.filter((i) => i.progress < 100);
  const overdue = issues.filter(isOverdue);
  const resolved = issues.filter((i) => i.progress === 100);
  const resolvedRate = issues.length ? Math.round(resolved.length / issues.length * 100) : 0;
  const resetFilters = () => {
    setSearch(""); setProjects([]);
    setPriorities([]); setTypes([]); setAssignees([]); setProposers([]);
  };

  const addProject = useCallback(async (name: string) => {
    const projectName = name.trim();
    if (!projectName) return;
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: projectName, createdBy: currentUser?.accountId || "system" }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.project) setProjectOptions((current) => [...current, data.project]);
      } else if (response.status === 409) {
        setToast("项目名称已存在");
      }
    } catch {
      setToast("创建项目失败");
    }
  }, [currentUser]);

  const removeProject = useCallback(async (name: string) => {
    const project = projectOptions.find((p) => p.name === name);
    if (!project) return;
    try {
      await fetch("/api/projects", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: project.id }),
      });
      setProjectOptions((current) => current.filter((p) => p.name !== name));
    } catch {
      setToast("删除项目失败");
    }
  }, [projectOptions]);

  const startResize = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = asideWidth;
    const move = (moveEvent: MouseEvent) => setAsideWidth(Math.min(320, Math.max(200, startWidth + moveEvent.clientX - startX)));
    const stop = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", stop);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stop);
  }, [asideWidth]);

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = filtered.map((i) => ({
      ID: i.id, 类型: i.type, 标题: i.title, 详细描述: i.description, 所属项目: i.project,
      优先级: i.priority, 提出人: i.submitter, 提交时间: i.submittedAt, 承接人: i.assignees.join("、"),
      DDL: i.ddl || "", 状态: i.status, "当前进度(%)": i.progress, 进度说明: i.progressText,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 8 }, { wch: 10 }, { wch: 34 }, { wch: 56 }, { wch: 20 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 36 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Badcase与需求台账");
    XLSX.writeFile(book, `小闪3.0_Badcase需求台账_${new Date().toISOString().slice(0, 10)}.xlsx`);
    setToast(`已导出 ${rows.length} 条记录`);
  }

  async function importExcel(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]]);
      let imported = 0;
      for (const row of rows) {
        const title = String(row["标题"] || row.title || "").trim();
        if (!title) continue;
        const projectName = String(row["所属项目"] || row["项目"] || row.project || "通用");
        const projectId = projectOptions.find((p) => p.name === projectName)?.id || projectOptions[0]?.id || 0;
        const assigneeNames = String(row["承接人"] || row.assignees || "").split(/[、,，;/]/).map((v) => v.trim()).filter(Boolean);
        const assigneeIds = assigneeNames.map((n) => userOptions.find((u) => u.displayName === n)?.id).filter((id): id is number => !!id);
        const payload = {
          title,
          type: String(row["类型"] || row.type || "badcase").toLowerCase() === "需求" ? "需求" : "badcase",
          description: String(row["详细描述"] || row["描述"] || row.description || "历史记录导入"),
          projectId,
          priority: PRIORITIES.includes(String(row["优先级"] || row.priority || "P2") as Issue["priority"]) ? String(row["优先级"] || row.priority) : "P2",
          assigneeIds,
          ddl: row["DDL"] ? String(row["DDL"]).slice(0, 10) : "",
          progress: Number(row["当前进度(%)"] || row["进度"] || 0),
          progressText: String(row["进度说明"] || row["备注"] || ""),
          submitterId: currentUser?.id,
          submitter: currentUser?.displayName,
        };
        if (!payload.ddl) continue;
        const response = await fetch("/api/issues", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
        if (response.ok) imported++;
      }
      await fetchData(true);
      setToast(`成功导入 ${imported} 条记录`);
    } catch {
      setToast("导入失败，请检查 Excel 表头与内容");
    } finally {
      event.target.value = "";
    }
  }

  const navItems = [
    { id: "overview" as View, label: "全局看板", icon: "/workbench-icons/grid.svg" },
    { id: "issues" as View, label: "全部记录", icon: "/workbench-icons/scheduled.svg", count: issues.length },
    { id: "mine" as View, label: "我的待办", icon: "/workbench-icons/pin.svg", count: active.filter((i) => i.assignees.includes(currentUser?.displayName || "")).length },
  ];

  // Show loading while checking auth
  if (!authChecked) {
    return <div className="app-shell"><div className="main"><div className="loading-state"><Loader2 className="spin" /><span>正在验证身份…</span></div></div></div>;
  }

  // Redirect to login if not authenticated
  if (!currentUser) {
    return <div className="app-shell"><div className="main"><div className="loading-state" style={{ flexDirection: "column", gap: 16, padding: 40 }}>
      <UserRound size={40} />
      <span style={{ fontSize: 16, fontWeight: 500 }}>需要美团 SSO 登录</span>
      <span style={{ fontSize: 13, color: "#666", textAlign: "center", maxWidth: 400 }}>
        请先在新标签页登录美团内网（如 km.sankuai.com 或 123.sankuai.com），<br/>然后刷新此页面。
      </span>
      <button
        onClick={() => window.location.reload()}
        style={{ marginTop: 8, padding: "8px 24px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 14 }}
      >
        我已登录，刷新页面
      </button>
      <a href="https://ssosv.sankuai.com/sson/login?service=https%3A%2F%2Fkm.sankuai.com" target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "#2563eb" }}>
        打开美团 SSO 登录页
      </a>
    </div></div></div>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" style={{ width: asideWidth }}>
        <div className="brand">
          <strong>小闪工作台</strong>
        </div>
        <nav className="side-nav" aria-label="主导航">
          {navItems.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>
            <img src={item.icon} alt="" /><span>{item.label}</span>{item.count !== undefined && <em>{item.count}</em>}
          </button>)}
        </nav>
        <div className="side-summary">
          <div><span>本周解决</span><strong>{resolved.length}</strong></div>
          <div className="mini-progress"><i style={{ width: `${resolvedRate}%` }} /></div>
          <small>整体完成率 {resolvedRate}%</small>
        </div>
        <div className="user-card"><div><strong>{currentUser.displayName}</strong><span>当前使用者</span></div><MoreHorizontal size={18} /></div>
      </aside>
      <div className="aside-divider" onMouseDown={startResize} />

      <main className="main">
        <header className="topbar">
          <div className="top-actions">
            <button className="icon-btn" onClick={() => fetchData(true)} aria-label="刷新"><RefreshCw size={18} className={refreshing ? "spin" : ""} /></button>
            <button className="icon-btn notification" aria-label="通知"><Bell size={18} /><i /></button>
            <span className="sync-state"><i /> 60 秒自动刷新</span>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <h1>{view === "overview" ? "项目总览" : view === "mine" ? "我的待办" : "Badcase & 需求台账"}</h1>
              <p>{view === "overview" ? "掌握风险、进度与团队负载，让每一项问题都有明确去向。" : view === "mine" ? `聚焦分配给 ${currentUser.displayName} 的未完成事项。` : "统一收集、分配、跟踪多项目中的问题与需求。"}</p>
            </div>
            <div className="heading-actions">
              <button className="secondary" onClick={() => importRef.current?.click()}><Upload size={16} />导入</button>
              <button className="secondary" onClick={exportExcel}><Download size={16} />导出 Excel</button>
            </div>
          </div>
          <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={importExcel} />

          {loading ? <LoadingState /> : view === "overview" ? (
            <Overview issues={issues} activities={activities} onOpen={(issue) => setSelected(issue)} onViewAll={() => setView("issues")} />
          ) : (
            <IssueRegistry
              issues={filtered} total={issues.length} search={search} setSearch={setSearch}
              projectOptions={projectNames} projects={projects} setProjects={setProjects}
              priorities={priorities} setPriorities={setPriorities} types={types} setTypes={setTypes}
              peopleOptions={userNames} assignees={assignees} setAssignees={setAssignees}
              proposers={proposers} setProposers={setProposers} reset={resetFilters}
              currentUser={currentUser}
              onOpen={setSelected} onNew={() => setNewOpen(true)}
              onProgressUpdated={async () => { await fetchData(true); }}
              onDeleted={async (count) => { setSelected(null); await fetchData(true); setToast(`已删除 ${count} 条记录`); }}
            />
          )}
        </div>
      </main>

      {newOpen && <NewIssueModal currentUser={currentUser} people={userOptions} projects={projectOptions} onAddProject={addProject} onRemoveProject={removeProject} onClose={() => setNewOpen(false)} onCreated={async () => { setNewOpen(false); await fetchData(true); setToast("记录创建成功"); }} />}
      {selected && <DetailDrawer currentUser={currentUser} people={userOptions} projects={projectOptions} issue={selected} comments={comments.filter((c) => c.issueId === selected.id)} onClose={() => setSelected(null)} onUpdated={async () => { await fetchData(true); setToast("更新已保存"); }} />}
      {toast && <div className="toast"><CheckCircle2 size={18} />{toast}</div>}
    </div>
  );
}

function LoadingState() {
  return <div className="loading-state"><Loader2 className="spin" /><span>正在同步项目数据…</span></div>;
}

function Overview({ issues, activities, onOpen, onViewAll }: { issues: Issue[]; activities: Activity[]; onOpen: (issue: Issue) => void; onViewAll: () => void }) {
  const [activityPerson, setActivityPerson] = useState("");
  const active = issues.filter((i) => i.progress < 100);
  const overdue = issues.filter(isOverdue);
  const p0 = active.filter((i) => i.priority === "P0");
  const resolved = issues.filter((i) => i.progress === 100);
  const rate = issues.length ? Math.round(resolved.length / issues.length * 100) : 0;
  const projectData = [...new Set(issues.map((issue) => issue.project))].map((name) => ({ name: name.replace("小闪3.0-", ""), count: issues.filter((i) => i.project === name).length })).filter((v) => v.count);
  const maxProject = Math.max(...projectData.map((v) => v.count), 1);
  const statusData = STATUSES.map((name) => ({ name, count: issues.filter((i) => i.status === name).length }));
  const workload = [...new Set(active.flatMap((issue) => issue.assignees))].map((name) => ({ name, count: active.filter((i) => i.assignees.includes(name)).length }))
    .filter((v) => v.count).sort((a, b) => b.count - a.count).slice(0, 5);
  const maxLoad = Math.max(...workload.map((v) => v.count), 1);
  const focus = [...active].sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)).slice(0, 5);
  const activityPeople = [...new Set(activities.map((item) => item.author))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const visibleActivities = activities
    .filter((item) => !activityPerson || item.author === activityPerson)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-100).reverse();

  return <>
    <section className="metric-grid">
      <Metric label="进行中事项" value={active.length} note={`共 ${issues.length} 条记录`} icon={<CircleDot />} tone="blue" />
      <Metric label="逾期未完成" value={overdue.length} note={overdue.length ? "需要优先跟进" : "当前无逾期"} icon={<AlertTriangle />} tone="orange" />
      <Metric label="P0 事项" value={p0.length} note={p0.length ? "需要优先跟进" : "暂无 P0 事项"} icon={<Zap />} tone="red" />
      <Metric label="整体完成率" value={`${rate}%`} note={`进度 100% 共 ${resolved.length} 项`} icon={<CheckCircle2 />} tone="green" />
    </section>

    <section className="dashboard-grid">
      <div className="panel project-panel">
        <PanelTitle title="项目分布" subtitle="各项目记录数量" action="查看全部" onAction={onViewAll} />
        <div className="bar-chart">
          {projectData.map((item) => <div className="bar-item" key={item.name}>
            <div className="bar-track"><i style={{ height: `${Math.max(18, item.count / maxProject * 100)}%` }}><span>{item.count}</span></i></div>
            <b>{item.name}</b>
          </div>)}
        </div>
      </div>
      <div className="panel status-panel">
        <PanelTitle title="状态概览" subtitle="当前流转状态" />
        <div className="status-chart">
          <div className="donut" style={{ "--a": `${statusData[0].count / Math.max(issues.length, 1) * 360}deg`, "--b": `${(statusData[0].count + statusData[1].count) / Math.max(issues.length, 1) * 360}deg`, "--c": `${(statusData[0].count + statusData[1].count + statusData[2].count) / Math.max(issues.length, 1) * 360}deg` } as React.CSSProperties}><strong>{issues.length}</strong><span>全部记录</span></div>
          <div className="legend">{statusData.map((s, index) => <div key={s.name}><i className={`legend-${index}`} /><span>{s.name}</span></div>)}</div>
        </div>
      </div>
      <div className="panel workload-panel">
        <PanelTitle title="承接人负载" subtitle="未完成事项数量" />
        <div className="workload-list">{workload.map((person, index) => <div key={person.name}>
          <span className="rank">{index + 1}</span><b>{person.name}</b>
          <div className="load-track"><i style={{ width: `${person.count / maxLoad * 100}%` }} /></div><strong>{person.count}</strong>
        </div>)}</div>
      </div>
    </section>

    <section className="lower-grid">
      <div className="panel focus-panel">
        <PanelTitle title="重点关注" subtitle="按风险与优先级排序" action="进入台账" onAction={onViewAll} />
        <div className="focus-table">
          <div className="table-head"><span>事项</span><span>承接人</span><span>DDL</span><span>状态</span></div>
          {focus.map((issue) => <button key={issue.id} onClick={() => onOpen(issue)}>
            <span className="focus-title"><PriorityPill priority={issue.priority} /><span><b>{issue.title}</b><small>#{String(issue.id).padStart(4, "0")} · {issue.project}</small></span></span>
            <PersonNames names={issue.assignees} />
            <DdlDisplay issue={issue} />
            <StatusPill status={issue.status} />
          </button>)}
        </div>
      </div>
      <div className="panel activity-panel">
        <div className="activity-panel-head"><PanelTitle title="最近动态" subtitle={`团队协作记录 · ${visibleActivities.length} 条`} />
          <select value={activityPerson} onChange={(event) => setActivityPerson(event.target.value)} aria-label="按人员筛选动态">
            <option value="">全部人员</option>{activityPeople.map((person) => <option key={person}>{person}</option>)}
          </select>
        </div>
        <div className="activity-list">{visibleActivities.map((item) => {
          const issue = issues.find((i) => i.id === item.issueId);
          return <div key={item.id}><span><b>{item.author}</b> {item.action}<small>{issue?.title || `记录 #${item.issueId}`} · {fmtDate(item.createdAt, true)}</small></span></div>;
        })}{!visibleActivities.length && <div className="subtle-empty">暂无匹配的协作动态</div>}</div>
      </div>
    </section>
  </>;
}

function Metric({ label, value, note, icon, tone }: { label: string; value: string | number; note: string; icon: React.ReactNode; tone: string }) {
  return <div className={`metric metric-${tone}`}><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div><i>{icon}</i></div>;
}

function PanelTitle({ title, subtitle, action, onAction }: { title: string; subtitle: string; action?: string; onAction?: () => void }) {
  return <div className="panel-title"><div><h2>{title}</h2><span>{subtitle}</span></div>{action && <button onClick={onAction}>{action}<ChevronRight size={15} /></button>}</div>;
}

function IssueRegistry(props: {
  issues: Issue[]; total: number; search: string; setSearch: (v: string) => void;
  projectOptions: string[];
  projects: string[]; setProjects: (v: string[]) => void;
  priorities: string[]; setPriorities: (v: string[]) => void; types: string[]; setTypes: (v: string[]) => void;
  peopleOptions: string[]; assignees: string[]; setAssignees: (v: string[]) => void;
  proposers: string[]; setProposers: (v: string[]) => void; reset: () => void;
  currentUser: { id: number; accountId: string; displayName: string };
  onOpen: (i: Issue) => void; onNew: () => void; onProgressUpdated: () => Promise<void>; onDeleted: (count: number) => Promise<void>;
}) {
  const [mode, setMode] = useState<"list" | "board">("list");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const hasFilter = !!props.search || [props.projects, props.priorities, props.types, props.assignees, props.proposers].some((values) => values.length > 0);
  const allSelected = props.issues.length > 0 && props.issues.every((issue) => selectedIds.includes(issue.id));
  useEffect(() => {
    const visibleIds = new Set(props.issues.map((issue) => issue.id));
    setSelectedIds((current) => current.filter((id) => visibleIds.has(id)));
  }, [props.issues]);
  const toggleOne = (id: number) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const toggleAll = () => setSelectedIds(allSelected ? [] : props.issues.map((issue) => issue.id));
  async function deleteOne(issue: Issue) {
    if (!window.confirm(`确认删除「${issue.title}」吗？删除后无法恢复。`)) return;
    const response = await fetch(`/api/issues/${issue.id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ actorId: props.currentUser.id }) });
    if (response.ok) {
      setSelectedIds((current) => current.filter((id) => id !== issue.id));
      await props.onDeleted(1);
    }
  }
  async function deleteSelected() {
    if (!selectedIds.length || !window.confirm(`确认删除已选择的 ${selectedIds.length} 条记录吗？删除后无法恢复。`)) return;
    const response = await fetch("/api/issues", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: selectedIds, actorId: props.currentUser.id }) });
    if (response.ok) {
      const count = selectedIds.length;
      setSelectedIds([]);
      await props.onDeleted(count);
    }
  }
  return <div className="registry">
    <div className="filter-panel">
      <div className="filter-row">
        <label className="list-search"><img src="/workbench-icons/search.svg" alt="" /><input value={props.search} onChange={(e) => props.setSearch(e.target.value)} placeholder="搜索记录…" /></label>
        <MultiSelectFilter icon={<Archive />} label="项目" values={props.projects} onChange={props.setProjects} options={props.projectOptions} />
        <MultiSelectFilter icon={<SlidersHorizontal />} label="类型" values={props.types} onChange={props.setTypes} options={["badcase", "需求"]} />
        <MultiSelectFilter icon={<AlertTriangle />} label="优先级" values={props.priorities} onChange={props.setPriorities} options={PRIORITIES} />
        <MultiSelectFilter icon={<UserRound />} label="提出人" values={props.proposers} onChange={props.setProposers} options={props.peopleOptions} />
        <MultiSelectFilter icon={<UserRound />} label="承接人" values={props.assignees} onChange={props.setAssignees} options={props.peopleOptions} />
        {hasFilter && <button className="reset" onClick={props.reset}><X size={15} />清空</button>}
      </div>
      <div className="list-toolbar">
        <div className="toolbar-summary">
          <span>共 <b>{props.issues.length}</b> 条结果 {props.issues.length !== props.total && `· 已从 ${props.total} 条中筛选`}</span>
          {mode === "list" && props.issues.length > 0 && <button className="select-all-action" onClick={toggleAll}><FilterCheckBox checked={allSelected} />{allSelected ? "取消全选" : "全选"}</button>}
          {!!selectedIds.length && <span className="selected-count">已选 {selectedIds.length} 条</span>}
        </div>
        <div className="list-tools">
          {!!selectedIds.length && <button className="danger-button" onClick={deleteSelected}><Trash2 size={15} />批量删除</button>}
          <button className="primary toolbar-new" onClick={props.onNew}><Plus size={15} />新建记录</button>
          <div className="mode-switch"><button className={mode === "list" ? "active" : ""} onClick={() => setMode("list")}><ListFilter size={15} />列表</button><button className={mode === "board" ? "active" : ""} onClick={() => setMode("board")}><LayoutDashboard size={15} />看板</button></div>
        </div>
      </div>
    </div>
    {mode === "list" ? <IssueTable currentUser={props.currentUser} issues={props.issues} selectedIds={selectedIds} allSelected={allSelected} onToggle={toggleOne} onToggleAll={toggleAll} onDelete={deleteOne} onOpen={props.onOpen} onNew={props.onNew} onProgressUpdated={props.onProgressUpdated} /> : <Kanban issues={props.issues} onOpen={props.onOpen} />}
  </div>;
}

function MultiSelectFilter({ icon, label, values, onChange, options }: {
  icon: React.ReactNode; label: string; values: string[]; onChange: (values: string[]) => void; options: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  const toggle = (value: string) => onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const display = values.length === 0 ? `全部${label}` : values.length === 1 ? values[0] : label;
  return <div ref={rootRef} className={`multi-filter ${open ? "open" : ""}`}>
    <button type="button" className="filter-trigger" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
      {icon}<span>{display}</span>{values.length > 0 && <em>{values.length}</em>}<ChevronDown size={14} />
    </button>
    {open && <div className="multi-menu">
      <button type="button" className={!values.length ? "selected" : ""} onClick={() => onChange([])}>
        <FilterCheckBox checked={!values.length} /><span>全部{label}</span>
      </button>
      {options.map((value) => <button type="button" key={value} className={values.includes(value) ? "selected" : ""} onClick={() => toggle(value)}>
        <FilterCheckBox checked={values.includes(value)} /><span>{value}</span>
      </button>)}
    </div>}
  </div>;
}

function FilterCheckBox({ checked }: { checked: boolean }) {
  return <span className={`filter-checkbox ${checked ? "checked" : ""}`} aria-hidden="true">
    {checked && <svg viewBox="0 0 16 16"><path d="M3.5 8.2 6.5 11l6-6" /></svg>}
  </span>;
}

function InlineProgressEditor({ currentUser, issue, onSaved }: { currentUser: { id: number; accountId: string; displayName: string }; issue: Issue; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(issue.progress);
  const [saving, setSaving] = useState(false);
  const savedValue = useRef(issue.progress);
  useEffect(() => {
    setValue(issue.progress);
    savedValue.current = issue.progress;
  }, [issue.progress]);
  async function commit() {
    if (saving || value === savedValue.current) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ progress: value, actorId: currentUser.id }),
    });
    if (response.ok) {
      savedValue.current = value;
      await onSaved();
    } else {
      setValue(savedValue.current);
    }
    setSaving(false);
  }
  return <span className={`issue-inline-progress editable ${saving ? "saving" : ""}`} onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
    <input aria-label={`调整 ${issue.title} 的进度`} type="range" min="0" max="100" step="5" value={value} onChange={(event) => setValue(Number(event.target.value))} onPointerUp={commit} onKeyUp={(event) => ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) && commit()} onBlur={commit} style={{ "--progress": `${value}%` } as React.CSSProperties} />
    <em>{value}%</em>
  </span>;
}

type SortKey = "title" | "project" | "type" | "priority" | "submitter" | "assignees" | "ddl" | "progress";

function SortHeader({ label, column, sortKey, direction, onSort }: {
  label: string; column: SortKey; sortKey: SortKey; direction: "asc" | "desc";
  onSort: (key: SortKey, direction: "asc" | "desc") => void;
}) {
  const active = sortKey === column;
  return <span className={`sort-header ${active ? "active" : ""}`}>
    <span>{label}</span>
    <span className="sort-actions">
      <button type="button" className={active && direction === "asc" ? "active" : ""} onClick={() => onSort(column, "asc")} aria-label={`${label}正序排列`} title="正序排列">
        <ArrowUp />
      </button>
      <button type="button" className={active && direction === "desc" ? "active" : ""} onClick={() => onSort(column, "desc")} aria-label={`${label}倒序排列`} title="倒序排列">
        <ArrowDown />
      </button>
    </span>
  </span>;
}

function IssueTable({ currentUser, issues, selectedIds, allSelected, onToggle, onToggleAll, onDelete, onOpen, onNew, onProgressUpdated }: {
  currentUser: { id: number; accountId: string; displayName: string }; issues: Issue[]; selectedIds: number[]; allSelected: boolean;
  onToggle: (id: number) => void; onToggleAll: () => void; onDelete: (issue: Issue) => void;
  onOpen: (i: Issue) => void; onNew: () => void; onProgressUpdated: () => Promise<void>;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const sortBy = (key: SortKey, direction: "asc" | "desc") => {
    setSortKey(key);
    setSortDirection(direction);
  };
  const sortedIssues = useMemo(() => [...issues].sort((left, right) => {
    const value = (issue: Issue) => {
      if (sortKey === "assignees") return issue.assignees.join("、");
      if (sortKey === "ddl") return issue.ddl || "";
      if (sortKey === "progress") return issue.progress;
      return issue[sortKey];
    };
    const a = value(left);
    const b = value(right);
    const result = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "zh-CN", { numeric: true });
    return sortDirection === "asc" ? result : -result;
  }), [issues, sortDirection, sortKey]);
  if (!issues.length) return <div className="panel"><Empty text="没有匹配的记录" /></div>;
  return <div className="panel issue-table">
    <div className="issue-head">
      <button className="row-select" onClick={onToggleAll} aria-label={allSelected ? "取消全选" : "全选"}><FilterCheckBox checked={allSelected} /></button>
      <SortHeader label="事项" column="title" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="项目" column="project" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="类型" column="type" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="优先级" column="priority" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="提出人" column="submitter" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="承接人" column="assignees" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="DDL" column="ddl" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="进度" column="progress" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <span>操作</span>
    </div>
    {sortedIssues.map((issue) => <div className={`issue-row ${selectedIds.includes(issue.id) ? "selected" : ""}`} key={issue.id} role="button" tabIndex={0} onClick={() => onOpen(issue)} onKeyDown={(event) => event.key === "Enter" && onOpen(issue)}>
      <button className="row-select" onClick={(event) => { event.stopPropagation(); onToggle(issue.id); }} aria-label={selectedIds.includes(issue.id) ? `取消选择 ${issue.title}` : `选择 ${issue.title}`}><FilterCheckBox checked={selectedIds.includes(issue.id)} /></button>
      <span className="issue-main"><span className="type-mark" aria-hidden="true" style={{ width: 2, height: 10, display: "block", flex: "none", borderRadius: 1, backgroundColor: issue.type === "badcase" ? "var(--danger)" : "var(--demand)" }} /><span><b>{issue.title}</b></span></span>
      <span className="project-name">{issue.project.replace("小闪3.0-", "")}</span>
      <span className={`tiny-type type-${issue.type}`}>{issue.type}</span>
      <PriorityPill priority={issue.priority} />
      <PersonNames names={[issue.submitter]} />
      <PersonNames names={issue.assignees} />
      <DdlDisplay issue={issue} />
      <span className="progress-cell"><InlineProgressEditor currentUser={currentUser} issue={issue} onSaved={onProgressUpdated} /><StatusPill status={issue.status} /></span>
      <button className="row-delete" onClick={(event) => { event.stopPropagation(); onDelete(issue); }} aria-label={`删除 ${issue.title}`} title="删除"><Trash2 size={15} /></button>
    </div>)}
    <button className="add-row" onClick={onNew}><Plus size={16} />添加一条新记录</button>
  </div>;
}

function Kanban({ issues, onOpen }: { issues: Issue[]; onOpen: (i: Issue) => void }) {
  return <div className="kanban">{STATUSES.map((status) => {
    const list = issues.filter((i) => i.status === status);
    return <section key={status}><div className="kanban-head"><StatusPill status={status} /><b>{list.length}</b></div>
      <div className="kanban-list">{list.map((issue) => <button key={issue.id} onClick={() => onOpen(issue)}>
        <div><PriorityPill priority={issue.priority} /><span className={`tiny-type type-${issue.type}`}>{issue.type}</span></div>
        <h3>{issue.title}</h3><p>{issue.project}</p>
        <div className="kanban-meta"><PersonNames names={issue.assignees} /><DdlDisplay issue={issue} /></div>
        <div className="card-progress"><i style={{ width: `${issue.progress}%` }} /></div>
      </button>)}{!list.length && <div className="kanban-empty">暂无记录</div>}</div>
    </section>;
  })}</div>;
}

function NewIssueModal({ currentUser, people, projects, onAddProject, onRemoveProject, onClose, onCreated }: {
  currentUser: { id: number; accountId: string; displayName: string }; people: UserOption[]; projects: ProjectOption[]; onAddProject: (name: string) => void; onRemoveProject: (name: string) => void; onClose: () => void; onCreated: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [resolvingLink, setResolvingLink] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [newProject, setNewProject] = useState("");
  const [form, setForm] = useState({ title: "", type: "badcase", projectId: projects[0]?.id || 0, priority: "P1", description: "", assigneeIds: [currentUser.id], ddl: "" });
  const set = (key: string, value: unknown) => setForm((old) => ({ ...old, [key]: value }));
  const confirmProject = () => {
    const name = newProject.trim();
    if (!name) return;
    onAddProject(name);
    setNewProject("");
    setAddingProject(false);
  };
  const deleteProject = (name: string) => {
    if (projects.length <= 1) return;
    onRemoveProject(name);
    const current = projects.find((p) => p.name === name);
    if (form.projectId === current?.id) set("projectId", projects.find((p) => p.name !== name)?.id || 0);
  };
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const selected = [...(event.target.files || [])];
    setUploading(true);
    for (const file of selected) {
      const body = new FormData(); body.append("file", file);
      const response = await fetch("/api/attachments", { method: "POST", body });
      if (response.ok) { const data = await response.json(); setFiles((old) => [...old, data.attachment]); }
    }
    setUploading(false);
  }
  async function addLink() {
    const url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    setResolvingLink(true);
    const name = await resolveLinkTitle(url);
    setFiles((old) => [...old, { key: `link-${Date.now()}`, name, size: 0, type: "link", url }]);
    setLinkUrl("");
    setResolvingLink(false);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.ddl || !form.projectId) return;
    setSaving(true);
    const response = await fetch("/api/issues", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, attachments: files, submitterId: currentUser.id }) });
    setSaving(false); if (response.ok) onCreated();
  }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <form className="modal" onSubmit={submit}>
      <div className="modal-head"><div><span className="modal-icon"><Plus /></span><div><h2>新建记录</h2><p>记录一个 Badcase 或需求，并明确后续承接。</p></div></div><button type="button" onClick={onClose}><X /></button></div>
      <div className="form-body">
        <div className="type-toggle"><button type="button" className={form.type === "badcase" ? "active badcase" : ""} onClick={() => set("type", "badcase")}><AlertTriangle />Badcase<span>问题与异常</span></button><button type="button" className={form.type === "需求" ? "active demand" : ""} onClick={() => set("type", "需求")}><Sparkles />需求<span>功能与优化</span></button></div>
        <label className="field full"><span>标题 <b>*</b></span><input required autoFocus value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="用一句话描述问题或需求" /></label>
        <div className="field full description-field">
          <span>详细描述 <small>选填</small></span>
          <textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="请说明复现步骤、预期结果与实际结果，或补充需求背景…" rows={5} />
          <div className="description-support">
            <label className="upload-zone description-upload"><input type="file" multiple onChange={upload} /><Upload /><span><b>{uploading ? "正在上传…" : "上传截图或日志"}</b><small>支持图片、文档、压缩包，单个文件不超过 10MB</small></span></label>
            <div className="attachment-link-row"><Link2 size={16} /><input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addLink())} placeholder="粘贴学城链接，如 https://km.sankuai.com/..." /><button type="button" onClick={addLink} disabled={resolvingLink || !/^https?:\/\//i.test(linkUrl.trim())}>{resolvingLink ? "解析中…" : "添加链接"}</button></div>
            {!!files.length && <div className="file-list">{files.map((f) => <span key={f.key}>{f.type === "link" ? <Link2 size={14} /> : <Paperclip size={14} />}{f.name}<button type="button" onClick={() => setFiles(files.filter((x) => x.key !== f.key))}><X size={13} /></button></span>)}</div>}
          </div>
        </div>
        <label className="field full proposer-field"><span>提出人</span><input value={currentUser.displayName} disabled /></label>
        <div className="form-grid">
          <div className="field project-field">
            <span>所属项目 <b>*</b><button type="button" onClick={() => setAddingProject((value) => !value)}><Plus size={13} />新增项目</button></span>
            <select value={form.projectId} onChange={(e) => set("projectId", Number(e.target.value))}>{projects.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
            {addingProject && <div className="add-project-row">
              <input autoFocus value={newProject} onChange={(e) => setNewProject(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), confirmProject())} placeholder="输入项目名称" />
              <button type="button" onClick={confirmProject} disabled={!newProject.trim()}>添加</button>
              <button type="button" onClick={() => { setAddingProject(false); setNewProject(""); }}>取消</button>
            </div>}
            {addingProject && <div className="project-manage-list">{projects.map((p) => <div key={p.id}><span>{p.name}</span><button type="button" disabled={projects.length <= 1} onClick={() => deleteProject(p.name)} aria-label={`删除项目 ${p.name}`}><Trash2 /></button></div>)}</div>}
          </div>
          <label className="field"><span>优先级 <b>*</b></span><select value={form.priority} onChange={(e) => set("priority", e.target.value)}>{PRIORITIES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="field"><span>承接人</span><select value="" onChange={(e) => { const id = Number(e.target.value); if (id && !form.assigneeIds.includes(id)) set("assigneeIds", [...form.assigneeIds, id]); }}><option value="">选择承接人</option>{people.map((v) => <option key={v.id} value={v.id}>{v.displayName}</option>)}</select><div className="selected-people">{form.assigneeIds.map((id) => { const person = people.find((p) => p.id === id); return person ? <button type="button" key={id} onClick={() => set("assigneeIds", form.assigneeIds.filter((a) => a !== id))}>{person.displayName}<X size={12} /></button> : null; })}</div></label>
          <div className="field"><span>期望完成时间（DDL） <b>*</b></span><DatePicker value={form.ddl} onChange={(value) => set("ddl", value)} /></div>
        </div>
      </div>
      <div className="modal-foot"><span><span className="shortcut-key">⌘</span><span className="shortcut-key">↵</span> 快速提交</span><div><button type="button" className="secondary" onClick={onClose}>取消</button><button className="primary" disabled={saving || !form.ddl || !form.projectId} title={!form.ddl ? "请先设置 DDL" : undefined}>{saving && <Loader2 className="spin" />}创建记录<ArrowRight /></button></div></div>
    </form>
  </div>;
}

function DetailDrawer({ currentUser, people, projects, issue, comments, onClose, onUpdated }: {
  currentUser: { id: number; accountId: string; displayName: string }; people: UserOption[]; projects: ProjectOption[]; issue: Issue; comments: Comment[]; onClose: () => void; onUpdated: () => void;
}) {
  const [title, setTitle] = useState(issue.title);
  const [description, setDescription] = useState(issue.description);
  const [type, setType] = useState<Issue["type"]>(issue.type);
  const [projectId, setProjectId] = useState(issue.projectId);
  const [priority, setPriority] = useState<Issue["priority"]>(issue.priority);
  const [ddl, setDdl] = useState(issue.ddl || "");
  const [progressText, setProgressText] = useState(issue.progressText);
  const [assigneeIds, setAssigneeIds] = useState<number[]>(issue.assigneeIds);
  const [attachments, setAttachments] = useState(issue.attachments);
  const [linkUrl, setLinkUrl] = useState("");
  const [resolvingLink, setResolvingLink] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  async function uploadAttachment(event: ChangeEvent<HTMLInputElement>) {
    setUploading(true);
    for (const file of [...(event.target.files || [])]) {
      const body = new FormData(); body.append("file", file);
      const response = await fetch("/api/attachments", { method: "POST", body });
      if (response.ok) {
        const data = await response.json();
        setAttachments((old) => [...old, data.attachment]);
      }
    }
    event.target.value = "";
    setUploading(false);
  }
  async function addAttachmentLink() {
    const url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    setResolvingLink(true);
    const name = await resolveLinkTitle(url);
    setAttachments((old) => [...old, { key: `link-${Date.now()}`, name, size: 0, type: "link", url }]);
    setLinkUrl("");
    setResolvingLink(false);
  }
  async function update() {
    if (!title.trim() || !projectId || !ddl) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: title.trim(), description: description.trim(), type, projectId, priority, ddl,
        progressText, assigneeIds, attachments, actorId: currentUser.id,
      }),
    });
    setSaving(false); if (response.ok) { onUpdated(); onClose(); }
  }
  async function addComment() {
    if (!comment.trim()) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}/comments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ authorId: currentUser.id, content: comment }) });
    setSaving(false); if (response.ok) { setComment(""); onUpdated(); }
  }
  const derivedStatus = statusFromProgress(issue.progress);
  return <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <aside className="drawer">
      <div className="drawer-head"><div><span>#{String(issue.id).padStart(4, "0")}</span><PriorityPill priority={priority} /><span className={`tiny-type type-${type}`}>{type}</span></div><button onClick={onClose}><X /></button></div>
      <div className="drawer-scroll">
        <section className="record-editor">
          <div className="type-toggle edit-type-toggle">
            <button type="button" className={type === "badcase" ? "active badcase" : ""} onClick={() => setType("badcase")}><AlertTriangle /><span><strong>Badcase</strong><small>问题与异常</small></span></button>
            <button type="button" className={type === "需求" ? "active demand" : ""} onClick={() => setType("需求")}><Sparkles /><span><strong>需求</strong><small>功能与优化</small></span></button>
          </div>
          <label className="field"><span>标题 <b>*</b></span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="field"><span>详细描述 <small>选填</small></span><textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <div className="detail-attachments"><h4>补充资料 <em>{attachments.length}</em></h4>
          {!!attachments.length && <div className="attachments">{attachments.map((file) => <div className="attachment-item" key={file.key}><a href={file.url} target="_blank">{file.type === "link" ? <Link2 /> : <Paperclip />}<span><AttachmentName file={file} /><small>{file.type === "link" ? file.url : `${Math.max(1, Math.round(file.size / 1024))} KB`}</small></span><Download /></a><button type="button" onClick={() => setAttachments(attachments.filter((item) => item.key !== file.key))}><X size={14} /></button></div>)}</div>}
          <label className="upload-zone detail-upload"><input type="file" multiple onChange={uploadAttachment} /><Upload /><span><b>{uploading ? "正在上传…" : "上传文件"}</b><small>图片、文档、日志或压缩包</small></span></label>
          <div className="attachment-link-row"><Link2 size={16} /><input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addAttachmentLink())} placeholder="粘贴学城链接" /><button type="button" onClick={addAttachmentLink} disabled={resolvingLink || !/^https?:\/\//i.test(linkUrl.trim())}>{resolvingLink ? "解析中…" : "添加"}</button></div>
          </div>
          <div className="edit-form-grid">
            <label className="field"><span>所属项目 <b>*</b></span><select value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="field"><span>优先级 <b>*</b></span><select value={priority} onChange={(e) => setPriority(e.target.value as Issue["priority"])}>{PRIORITIES.map((value) => <option key={value}>{value}</option>)}</select></label>
            <div className="field"><span>期望完成时间（DDL） <b>*</b></span><DatePicker value={ddl} onChange={setDdl} /></div>
            <label className="field"><span>承接人</span><select value="" onChange={(e) => { const id = Number(e.target.value); if (id && !assigneeIds.includes(id)) setAssigneeIds([...assigneeIds, id]); }}><option value="">添加承接人</option>{people.filter((p) => !assigneeIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>
          </div>
          <div className="selected-people">{assigneeIds.map((id) => { const person = people.find((p) => p.id === id); return person ? <button type="button" key={id} onClick={() => setAssigneeIds(assigneeIds.filter((a) => a !== id))}>{person.displayName}<X size={12} /></button> : null; })}</div>
          <div className="detail-meta"><span><UserRound />提出人：{issue.submitter}</span><span><Clock3 />{fmtDate(issue.submittedAt, true)}</span></div>
        </section>
        <section className="progress-editor">
          <h3>处理说明</h3>
          <div className="derived-status"><span>当前状态</span><StatusPill status={derivedStatus} /></div>
          <label><span>进度说明</span><textarea rows={3} value={progressText} onChange={(e) => setProgressText(e.target.value)} placeholder="补充当前进展、阻塞点或下一步…" /></label>
          <button className="primary save-update" onClick={update} disabled={saving || !title.trim() || !projectId || !ddl}>{saving && <Loader2 className="spin" />}保存更新</button>
        </section>
        <section className="comments"><h3>处理备注 <em>{comments.length}</em></h3>
          <div className="comment-box"><textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="追加处理记录，支持多人协作…" rows={3} /><button onClick={addComment} disabled={!comment.trim() || saving}>发送</button></div>
          <div className="comment-list">{comments.map((item) => <div key={item.id}><div><p><b>{item.author}</b><span>{fmtDate(item.createdAt, true)}</span></p><div>{item.content}</div></div></div>)}{!comments.length && <div className="subtle-empty">还没有处理备注</div>}</div>
        </section>
      </div>
      <div className="drawer-foot"><span><Clock3 />DDL {fmtDate(ddl)} {isOverdue({ ...issue, ddl }) && <b>已逾期</b>}</span><StatusPill status={derivedStatus} /></div>
    </aside>
  </div>;
}
