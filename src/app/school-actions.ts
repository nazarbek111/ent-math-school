"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser, getLang, isAdmin } from "@/lib/request-context";
import {
  createHomework,
  createLead,
  createLive,
  deleteHomework,
  deleteLive,
  markLeadHandled,
  markLessonRead,
  sendChatMessage,
  startHomework,
} from "@/lib/school";
import { ensureUser } from "@/lib/request-context";
import { hasFeature } from "@/lib/subscriptions";
import { almatyDate, HW_TASKS_MAX, HW_TASKS_MIN, normalizePhone, validateMessage } from "@/lib/school-rules";

/** Данные изменились — сбрасываем кэш страниц, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

async function requireCurator() {
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  if (me.role !== "curator") redirect("/");
  return me;
}

// ---------- урок ----------

export async function markRead(formData: FormData) {
  const topicId = String(formData.get("topicId") ?? "").slice(0, 64);
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  await ensureUser(me.id);
  if (topicId) await markLessonRead(me.id, topicId);
  fresh();
  redirect(`/course/${encodeURIComponent(topicId)}#practice`);
}

// ---------- заявка с главной ----------

const leadSchema = z.object({
  name: z.string().trim().min(2).max(60),
  // +7 / 8 и 10 цифр — казахстанский мобильный
  phone: z
    .string()
    .transform((p) => normalizePhone(p))
    .refine((p): p is string => p !== null),
  grade: z.enum(["9", "10", "11", "graduate"]),
  plan: z.enum(["starter", "pro", "vip", "unsure"]),
});

export async function submitLead(formData: FormData) {
  const parsed = leadSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    grade: formData.get("grade"),
    plan: formData.get("plan") || "unsure",
  });
  if (!parsed.success) {
    // Сохраняем выбранный тариф, чтобы после ошибки не выбирать заново
    const plan = String(formData.get("plan") ?? "").replace(/[^a-z]/g, "").slice(0, 10);
    redirect(`/school?lead=error${plan ? `&plan=${plan}` : ""}#lead`);
  }
  // Не больше 3 заявок с одного номера в час — защита от спама
  if (!(await rateLimit(`lead:${parsed.data.phone}`, 3, 60 * 60_000))) redirect(`/school?lead=sent#lead`);
  await createLead({ ...parsed.data, lang: await getLang() });
  fresh();
  redirect(`/school?lead=sent#lead`);
}

export async function adminHandleLead(formData: FormData) {
  if (!(await isAdmin())) redirect("/admin");
  await markLeadHandled(String(formData.get("id") ?? ""));
  fresh();
  redirect("/admin#leads");
}

// ---------- домашка ----------

export async function startHomeworkAction(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  const id = await startHomework(me.id, me.curatorId, String(formData.get("homeworkId") ?? ""));
  if (!id) redirect((await hasFeature(me.id, "pro")) ? "/" : "/plans?feature=pro");
  redirect(`/practice/${id}`);
}

const hwSchema = z.object({
  topicId: z.string().max(64),
  dueDate: z.string(),
  comment: z.string().trim().max(300).optional(),
  taskCount: z.coerce.number().int().min(HW_TASKS_MIN).max(HW_TASKS_MAX),
  who: z.enum(["all", "pick"]),
});

export async function createHomeworkAction(formData: FormData) {
  const me = await requireCurator();
  const parsed = hwSchema.safeParse({
    topicId: formData.get("topicId"),
    dueDate: formData.get("dueDate"),
    comment: formData.get("comment") || undefined,
    taskCount: formData.get("taskCount"),
    who: formData.get("who") || "all",
  });
  if (!parsed.success) redirect("/curator/homework?error=tasks");
  const due = almatyDate(parsed.data.dueDate);
  if (!due || due.getTime() < Date.now()) redirect("/curator/homework?error=date");

  // Индивидуальная выдача: только отмеченные ученики (createHomework отбросит чужих)
  const studentIds = parsed.data.who === "pick" ? formData.getAll("studentId").map((v) => String(v).slice(0, 64)) : null;
  const res = await createHomework(me.id, {
    topicId: parsed.data.topicId === "mixed" ? null : parsed.data.topicId,
    dueAt: due,
    comment: parsed.data.comment || null,
    taskCount: parsed.data.taskCount,
    studentIds,
  });
  fresh();
  if (!res.ok) redirect(`/curator/homework?error=${res.reason === "nobody" ? "nobody" : "topic"}`);
  redirect("/curator/homework?created=1");
}

export async function deleteHomeworkAction(formData: FormData) {
  const me = await requireCurator();
  await deleteHomework(me.id, String(formData.get("id") ?? ""));
  fresh();
  redirect("/curator/homework");
}

// ---------- эфиры ----------

const liveSchema = z.object({
  title: z.string().trim().min(3).max(80),
  date: z.string(),
  time: z.string(),
  url: z.url().refine((u) => u.startsWith("https://"), "https"),
});

export async function createLiveAction(formData: FormData) {
  const me = await requireCurator();
  const parsed = liveSchema.safeParse({
    title: formData.get("title"),
    date: formData.get("date"),
    time: formData.get("time"),
    url: formData.get("url"),
  });
  const startsAt = parsed.success ? almatyDate(parsed.data.date, parsed.data.time) : null;
  if (!parsed.success || !startsAt) redirect("/curator/live?error=1");
  await createLive(me.id, { title: parsed.data.title, startsAt, url: parsed.data.url });
  fresh();
  redirect("/curator/live?created=1");
}

export async function deleteLiveAction(formData: FormData) {
  const me = await requireCurator();
  await deleteLive(me.id, String(formData.get("id") ?? ""));
  fresh();
  redirect("/curator/live");
}

// ---------- чат куратора и ученика ----------

/** Одна форма для обеих сторон: куратор пишет своему ученику (studentId), ученик — своему куратору. */
export async function sendMessageAction(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || (me.role !== "curator" && me.role !== "student")) redirect("/login");
  const studentId = me.role === "curator" ? String(formData.get("studentId") ?? "").slice(0, 64) : me.id;
  const back = me.role === "curator" ? `/curator/${studentId}` : "/me";
  const text = validateMessage(String(formData.get("text") ?? ""));
  if (!text) redirect(`${back}?chat_error=empty#chat`);
  if (!(await rateLimit(`msg:${me.id}`, 30, 60_000))) redirect(`${back}?chat_error=rate#chat`);
  const ok = await sendChatMessage(me, me.role === "curator" ? studentId : null, text);
  fresh();
  if (!ok && me.role === "student" && !(await hasFeature(me.id, "pro"))) redirect("/plans?feature=pro");
  if (!ok) redirect(me.role === "curator" ? "/curator" : `${back}?chat_error=nocurator#chat`);
  redirect(`${back}?chat=sent#chat`);
}
