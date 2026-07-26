import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("keeps the workbench visual system and local icon assets", async () => {
  const [css, dashboard] = await Promise.all([
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
  ]);

  assert.match(css, /--page:\s*#fafaf9/);
  assert.match(css, /--aside:\s*#f7faff/);
  assert.match(css, /--active:\s*#edf2ff/);
  assert.match(css, /--brand:\s*#315fdb/);
  assert.match(css, /--people:\s*#4f7469/);
  assert.match(css, /--demand:\s*#315fdb/);
  assert.match(css, /--slate:\s*#68717d/);
  assert.match(css, /"PingFang SC"/);
  assert.match(css, /\.filter-checkbox\.checked/);
  assert.match(css, /\.type-mark\s*\{\s*width:\s*2px;\s*height:\s*10px/);
  assert.match(dashboard, /className="type-mark"[\s\S]*width: 2, height: 10/);
  assert.doesNotMatch(dashboard, /className=\{`type-icon type-\$\{issue\.type\}`\}/);

  await Promise.all(
    ["grid.svg", "scheduled.svg", "pin.svg", "collapse.svg", "search.svg"].map(
      (name) => access(new URL(`public/workbench-icons/${name}`, root)),
    ),
  );
});

test("supports checkbox multi-select filters and a list-level create action", async () => {
  const dashboard = await readFile(new URL("app/Dashboard.tsx", root), "utf8");

  for (const label of ["项目", "类型", "优先级", "提出人", "承接人"]) {
    assert.match(dashboard, new RegExp(`label="${label}"`));
  }

  assert.match(dashboard, /function MultiSelectFilter/);
  assert.match(dashboard, /function FilterCheckBox/);
  assert.match(dashboard, /values\.includes\(value\)/);
  assert.match(dashboard, /className="primary toolbar-new".*新建记录/);
  assert.doesNotMatch(dashboard, /<p>快捷操作<\/p>/);
});

test("keeps filters and table columns in product order and closes filters outside", async () => {
  const dashboard = await readFile(new URL("app/Dashboard.tsx", root), "utf8");
  const filterStart = dashboard.indexOf('className="filter-row"');
  const filterEnd = dashboard.indexOf("hasFilter &&", filterStart);
  const filterMarkup = dashboard.slice(filterStart, filterEnd);

  const positions = ["list-search", 'label="项目"', 'label="类型"', 'label="优先级"', 'label="提出人"', 'label="承接人"'].map((token) => filterMarkup.indexOf(token));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  assert.doesNotMatch(filterMarkup, /label="状态"/);
  assert.match(dashboard, /label="事项" column="title"[\s\S]*label="项目" column="project"[\s\S]*label="类型" column="type"[\s\S]*label="优先级" column="priority"[\s\S]*label="提出人" column="submitter"[\s\S]*label="承接人" column="assignees"/);
  assert.match(dashboard, /document\.addEventListener\("mousedown", closeOnOutside\)/);
  assert.match(dashboard, /event\.key === "Escape"/);
});

test("keeps priorities concise and supports adding projects", async () => {
  const dashboard = await readFile(new URL("app/Dashboard.tsx", root), "utf8");

  assert.match(dashboard, /const PRIORITIES[^=]*= \["P0", "P1", "P2"\]/);
  assert.doesNotMatch(dashboard, /priorityText|P3|紧急|P1 ·|P2 ·/);
  assert.match(dashboard, /新增项目/);
  assert.match(dashboard, /confirmProject/);
  assert.match(dashboard, /xiaoshan-custom-projects/);
});

test("uses lightweight identity and exposes proposer filtering", async () => {
  const dashboard = await readFile(new URL("app/Dashboard.tsx", root), "utf8");

  assert.match(dashboard, /xiaoshan-current-user/);
  assert.match(dashboard, /function IdentityModal/);
  assert.match(dashboard, /label="提出人"/);
  assert.match(dashboard, /proposers\.includes\(issue\.submitter\)/);
  assert.match(dashboard, /提出人: i\.submitter/);
  assert.match(dashboard, /assignees: \[currentUser\]/);
});

test("supports single, multi-select, select-all, and bulk deletion", async () => {
  const [dashboard, collectionRoute, itemRoute] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/api/issues/route.ts", root), "utf8"),
    readFile(new URL("app/api/issues/[id]/route.ts", root), "utf8"),
  ]);

  assert.match(dashboard, /selectedIds/);
  assert.match(dashboard, /取消全选|全选/);
  assert.match(dashboard, /批量删除/);
  assert.match(dashboard, /row-delete/);
  assert.match(dashboard, /window\.confirm/);
  assert.match(collectionRoute, /export async function DELETE/);
  assert.match(itemRoute, /export async function DELETE/);
  assert.match(collectionRoute, /DELETE FROM comments/);
  assert.match(collectionRoute, /DELETE FROM activities/);
});

test("derives workflow status from progress and supports knowledge links", async () => {
  const [dashboard, collectionRoute, itemRoute, data] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/api/issues/route.ts", root), "utf8"),
    readFile(new URL("app/api/issues/[id]/route.ts", root), "utf8"),
    readFile(new URL("lib/data.ts", root), "utf8"),
  ]);

  assert.match(dashboard, /progress <= 0[\s\S]*"待分配"/);
  assert.match(dashboard, /progress >= 100[\s\S]*"已完成"/);
  assert.match(dashboard, /return "开发中"/);
  assert.match(dashboard, /issue-inline-progress/);
  assert.doesNotMatch(dashboard, /setStatus|状态<\/span><select/);
  assert.match(collectionRoute, /progress <= 0 \? "待分配" : progress >= 100 \? "已完成" : "开发中"/);
  assert.match(itemRoute, /progress <= 0 \? "待分配" : progress >= 100 \? "已完成" : "开发中"/);
  assert.match(data, /UPDATE issues SET status = CASE WHEN progress <= 0 THEN '待分配'/);
  assert.match(dashboard, /粘贴学城链接/);
  assert.match(dashboard, /addAttachmentLink/);
  assert.match(dashboard, /type: "link"/);
});

test("keeps list metadata visually concise", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.doesNotMatch(dashboard, /status === "开发中" && <span className="pulse-dot"/);
  assert.match(dashboard, /<PersonNames names=\{\[issue\.submitter\]\} \/>/);
  assert.match(dashboard, /<PersonNames names=\{issue\.assignees\} \/>/);
  assert.doesNotMatch(dashboard, /isOverdue\(issue\) && <AlertTriangle size=\{14\}/);
  assert.match(css, /\.priority-P0, \.priority-P1, \.priority-P2 \{ color: var\(--secondary\); background: transparent;/);
  assert.match(css, /\.type-badcase \{ color: var\(--danger\); background-color: transparent;/);
  assert.match(css, /\.type-需求 \{ color: var\(--demand\); background-color: transparent;/);
});

test("removes redundant sidebar control and groups supporting material with description", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.doesNotMatch(dashboard, /collapse-btn|asideCollapsed|setAsideCollapsed/);
  assert.match(css, /conic-gradient\(var\(--status-pending\).*var\(--status-active\).*var\(--status-done\)/);
  assert.match(dashboard, /className="field full description-field"[\s\S]*className="description-support"[\s\S]*upload-zone description-upload[\s\S]*attachment-link-row/);
  assert.match(dashboard, /className="record-editor"[\s\S]*className="detail-attachments"/);
});

test("uses a calendar picker, closes saved details, and shows remaining DDL time", async () => {
  const dashboard = await readFile(new URL("app/Dashboard.tsx", root), "utf8");

  assert.match(dashboard, /function DatePicker/);
  assert.match(dashboard, /className="date-picker-popover"/);
  assert.doesNotMatch(dashboard, /type="date"/);
  assert.match(dashboard, /if \(days < 0\) return "超时"/);
  assert.match(dashboard, /return `剩余 \$\{days\} 天`/);
  assert.match(dashboard, /function DdlDisplay/);
  assert.match(dashboard, /if \(response\.ok\) \{ onUpdated\(\); onClose\(\); \}/);
  assert.doesNotMatch(dashboard, /<span className="rank">\{index \+ 1\}<\/span><Avatar name=\{person\.name\}/);
});

test("keeps filters on one adaptive row and reveals full people names on hover", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(dashboard, /function PersonNames/);
  assert.match(dashboard, /className="person-hover-card" role="tooltip"/);
  assert.match(css, /\.filter-row \{[^}]*flex-wrap: nowrap;/);
  assert.match(css, /\.list-search \{[^}]*flex: 1\.8 1 220px;/);
  assert.match(css, /\.multi-filter \{[^}]*flex: 1 1 126px;/);
  assert.match(css, /\.person-names:hover \.person-hover-card, \.person-names:focus \.person-hover-card/);
});

test("separates progress color, requires DDL, and fills the kanban width", async () => {
  const [dashboard, css, collectionRoute] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/api/issues/route.ts", root), "utf8"),
  ]);

  assert.match(css, /--progress-color:\s*#168a96/);
  assert.match(css, /\.issue-inline-progress input\[type="range"\]::\-webkit-slider-runnable-track \{[^}]*var\(--progress-color\)/);
  assert.match(css, /\.kanban \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(dashboard, /期望完成时间（DDL） <b>\*<\/b>/);
  assert.match(dashboard, /disabled=\{saving \|\| !form\.ddl\}/);
  assert.match(dashboard, /if \(!form\.ddl\) return/);
  assert.match(collectionRoute, /error: "DDL 为必填项"/);
  assert.match(collectionRoute, /\.bind\([\s\S]*ddl, status, progress/);
});

test("supports scrollable person-filtered activity history and link title previews", async () => {
  const [dashboard, css, collectionRoute, previewRoute] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/api/issues/route.ts", root), "utf8"),
    readFile(new URL("app/api/link-preview/route.ts", root), "utf8"),
  ]);

  assert.match(collectionRoute, /LIMIT 200/);
  assert.match(collectionRoute, /ORDER BY created_at ASC/);
  assert.match(dashboard, /activityPerson/);
  assert.match(dashboard, /aria-label="按人员筛选动态"/);
  assert.match(dashboard, /\.slice\(0, 200\)/);
  assert.match(css, /\.activity-list \{[^}]*max-height: 410px;[^}]*overflow-y: auto;/);
  assert.match(dashboard, /async function resolveLinkTitle/);
  assert.match(dashboard, /function AttachmentName/);
  assert.match(previewRoute, /url\.hostname !== "km\.sankuai\.com"/);
  assert.match(previewRoute, /property=\["'\]og:title/);
  assert.match(previewRoute, /AbortSignal\.timeout\(5_000\)/);
});

test("labels status colors and allows complete issue editing", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(dashboard, /className=\{`legend-\$\{index\}`\}/);
  assert.match(css, /\.legend \.legend-0 \{ background: var\(--status-pending\); \}/);
  assert.match(css, /\.legend \.legend-1 \{ background: var\(--status-active\); \}/);
  assert.match(css, /\.legend \.legend-2 \{ background: var\(--status-done\); \}/);
  assert.match(dashboard, /const \[title, setTitle\] = useState\(issue\.title\)/);
  assert.match(dashboard, /const \[description, setDescription\] = useState\(issue\.description\)/);
  assert.match(dashboard, /const \[project, setProject\] = useState\(issue\.project\)/);
  assert.match(dashboard, /const \[priority, setPriority\] = useState/);
  assert.match(dashboard, /const \[ddl, setDdl\] = useState/);
  assert.match(dashboard, /JSON\.stringify\(\{[\s\S]*title: title\.trim\(\), description: description\.trim\(\), type, project, priority, ddl/);
  assert.match(dashboard, /disabled=\{saving \|\| !title\.trim\(\) \|\| !project \|\| !ddl\}/);
});

test("removes the duplicate global search and all person avatars", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.doesNotMatch(dashboard, /function Avatar|<Avatar|className="global-search"/);
  assert.doesNotMatch(css, /\.avatar(?:-sm|-stack)?\s*\{/);
  assert.doesNotMatch(css, /\.global-search/);
  assert.match(dashboard, /className="selected-people"[\s\S]*\{v\}<X size=\{12\}/);
});

test("allows deleting project options and keeps descriptions optional", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(dashboard, /const removeProject = useCallback/);
  assert.match(dashboard, /xiaoshan-hidden-projects/);
  assert.match(dashboard, /className="project-manage-list"/);
  assert.match(dashboard, /aria-label=\{`删除项目 \$\{name\}`\}/);
  assert.match(css, /\.project-manage-list/);
  assert.match(dashboard, /<span>详细描述 <small>选填<\/small><\/span>/);
  assert.doesNotMatch(dashboard, /<textarea required value=\{form\.description\}/);
  assert.doesNotMatch(dashboard, /!description\.trim\(\)/);
});

test("edits progress directly in list and removes progress controls from details", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
  ]);

  assert.match(dashboard, /function InlineProgressEditor/);
  assert.match(dashboard, /aria-label=\{`调整 \$\{issue\.title\} 的进度`\}/);
  assert.match(dashboard, /onPointerUp=\{commit\}/);
  assert.match(dashboard, /JSON\.stringify\(\{ progress: value, author: currentUser \}\)/);
  assert.match(css, /\.issue-inline-progress input\[type="range"\]/);
  assert.doesNotMatch(dashboard, /<div className="readonly-progress">/);
  assert.doesNotMatch(dashboard, /完成度 <b>\{issue\.progress\}%<\/b>/);
  assert.doesNotMatch(dashboard, /const \[progress, setProgress\]|setProgress\(/);
});

test("places progress on the right, removes record ids, and sorts every data column", async () => {
  const [dashboard, css, data] = await Promise.all([
    readFile(new URL("app/Dashboard.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("lib/data.ts", root), "utf8"),
  ]);

  assert.match(dashboard, /<span className="progress-cell"><InlineProgressEditor[\s\S]*<StatusPill status=\{issue\.status\}/);
  const issueTableMarkup = dashboard.slice(dashboard.indexOf("function IssueTable"), dashboard.indexOf("function Kanban"));
  assert.doesNotMatch(issueTableMarkup, /String\(issue\.id\)|<small>#/);
  for (const column of ["title", "project", "type", "priority", "submitter", "assignees", "ddl", "progress"]) {
    assert.match(dashboard, new RegExp(`column="${column}"`));
  }
  assert.match(dashboard, /function SortHeader/);
  assert.match(dashboard, /aria-label=\{`\$\{label\}正序排列`\}/);
  assert.match(dashboard, /aria-label=\{`\$\{label\}倒序排列`\}/);
  assert.match(dashboard, /setSortDirection\(direction\)/);
  assert.match(css, /\.sort-header/);
  assert.match(css, /\.sort-actions button\.active/);
  assert.match(css, /\.status-已完成/);
  assert.match(data, /progress >= 100 THEN '已完成'/);
});
