import { nodeDb } from "../lib/db";

export function getDb() {
  return nodeDb();
}
