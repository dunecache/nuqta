import type { ApprovalStatus } from "@/db/schema";

export type { ApprovalStatus };

export interface Cls {
  id: string;
  code: string;
  name: string;
  level: string;
  groupName: string;
  teacherName: string;
  ownerUserId: string;
}
export interface Mod {
  id: string;
  classId: string;
  name: string;
  nameAr: string;
  coef: number;
  examWeight: number;
}
export interface Assess {
  id: string;
  classId: string;
  moduleId: string;
  kind: string;
  name: string;
  maxScore: string;
  createdAt: string;
}
export interface MySub {
  status: string;
  value: number | null;
  photo: boolean;
  updatedAt: string;
}
export interface Notif {
  id: string;
  title: string;
  body: string;
  kind: string;
  read: boolean;
  createdAt: string;
}
export interface SessionUserInfo {
  id: string;
  email: string;
  name: string;
  role: "teacher" | "student";
}
