import type { Metadata } from "next";
import Dashboard from "./Dashboard";

export const metadata: Metadata = {
  title: "小闪 3.0 · Badcase & 需求管理台账",
  description: "统一收集、分配和跟踪小闪 3.0 项目中的 Badcase 与需求。",
};

export default function Home() {
  return <Dashboard />;
}
