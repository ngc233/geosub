"use server";
import { requireAdmin } from "../../../lib/admin-auth";
import { fetchVerifiedXPostOembed } from "../../../lib/quota-reset-monitor";
import { updateTag } from "next/cache";
import {
  AdminCommandInputError,
  executeAdminCommand,
} from "../../../lib/admin-command";
import {
  assertSettingsVersion,
  settingsVersion,
} from "../../../lib/admin-settings-version";
import {
  eventSchema,
  mergedEvents,
  readState,
  quotaKey,
  PUBLIC_QUOTA_RESET_CACHE_TAG,
} from "../../../lib/quota-reset-tracker";

export async function saveQuota(formData: FormData) {
  // Avoid holding a database transaction across an external network request.
  const imported =
    formData.get("op") === "import_x"
      ? await (async () => {
          await requireAdmin("settings.manage");
          return fetchVerifiedXPostOembed(
            String(formData.get("url") ?? "").trim(),
          ).catch(() => null);
        })()
      : undefined;
  if (imported === null)
    return { error: "无法核验 X 原帖，请检查官方账号、链接及网络。" };
  const result = await executeAdminCommand({
    name: "settings.quota.update",
    capability: "settings.manage",
    input: formData,
    parseInput: (raw) => {
      const form = raw as FormData;
      const field = (name: string) => String(form.get(name) ?? "").trim();
      const op = field("op");
      if (
        ![
          "import_x",
          "publish",
          "approve",
          "reject",
          "archive",
          "restore",
        ].includes(op)
      )
        throw new AdminCommandInputError("未知操作");
      return { op, field, recordVersion: form.get("recordVersion") };
    },
    execute: async ({ tx, input }) => {
      const { op, field } = input;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(721091525)`;
      const where = { settingKey: quotaKey };
      const rows = await tx.siteSetting.findMany({ where });
      assertSettingsVersion(rows, [quotaKey], input.recordVersion);
      const state = readState(rows[0]?.valueText);
      const records = mergedEvents(state, true);
      const now = new Date().toISOString();
      const localized = (name: string) => ({
        zh: field(name + "Zh"),
        en: field(name + "En"),
      });
      const copy = {
        title: localized("title"),
        summary: localized("summary"),
        scopeNote: localized("scopeNote"),
      };
      let eventId = field("id");
      if (op === "import_x" && imported) {
        const { id, url, ...post } = imported;
        eventId = "x-" + id;
        const duplicate = [
          ...records,
          ...state.candidates.map((c) => c.draft),
        ].some(
          (e) =>
            e.id === eventId ||
            e.sources.some(
              (s) =>
                new URL(s.url).hostname === "x.com" &&
                new URL(s.url).pathname.split("/")[3] === id,
            ),
        );
        if (duplicate)
          throw new AdminCommandInputError("此原帖已收录或已入审。");
        const draft = eventSchema.parse({
          ...post,
          id: eventId,
          kind: "rule_change",
          effectiveAtUtc: null,
          reviewedAt: now.slice(0, 10),
          tiers: ["Unspecified"],
          title: {
            zh: post.authorName + " 的公告",
            en: "Update from " + post.authorName,
          },
          summary: {
            zh: "请核实是否已生效并补充摘要",
            en: "Review the effective status and summarize this post",
          },
          scopeNote: { zh: "待核实", en: "To be verified" },
          sources: [{ url, label: "@" + post.authorHandle }],
        });
        state.candidates.push({
          candidateId: eventId,
          status: "pending",
          detectedAtUtc: now,
          evidenceQuote: post.evidenceQuote,
          draft,
        });
      } else if (op === "archive" || op === "restore") {
        const event = records.find((e) => e.id === eventId);
        if (!event || Boolean(event.archivedAt) !== (op === "restore"))
          throw new AdminCommandInputError("记录状态已变化，请刷新。");
        state.published = state.published.filter((e) => e.id !== eventId);
        state.published.push({
          ...event,
          archivedAt: op === "archive" ? now : null,
        });
      } else {
        const pending =
          op === "publish"
            ? null
            : state.candidates.find(
                (c) =>
                  c.candidateId === field("candidateId") &&
                  c.status === "pending",
              );
        if (op !== "publish" && !pending)
          throw new AdminCommandInputError("候选不存在或已处理。");
        if (pending) {
          if (
            op === "approve" &&
            pending.draft.authorHandle &&
            (copy.summary.zh === pending.draft.summary.zh ||
              copy.summary.en === pending.draft.summary.en ||
              copy.scopeNote.zh === "待核实" ||
              copy.scopeNote.en === "To be verified")
          )
            throw new AdminCommandInputError(
              "请核实事件类型，补全双语摘要与适用范围。",
            );
          pending.status = op === "reject" ? "rejected" : "approved";
          eventId = pending.draft.id;
        }
        if (op !== "reject") {
          let draft: unknown = pending
            ? {
                ...pending.draft,
                ...(pending.draft.authorHandle
                  ? {
                      kind: field("kind"),
                      tiers: field("tiers").split(/[,，]/),
                      effectiveAtUtc: field("effectiveAtUtc") || null,
                    }
                  : {}),
                ...copy,
                reviewedAt: now.slice(0, 10),
                archivedAt: null,
              }
            : {
                ...copy,
                authorHandle: field("authorHandle") || undefined,
                authorName: field("authorName") || undefined,
                evidenceQuote: field("evidenceQuote") || undefined,
                id: eventId || crypto.randomUUID(),
                tool: field("tool"),
                kind: field("kind"),
                announcedAtUtc: field("announcedAtUtc"),
                effectiveAtUtc: field("effectiveAtUtc") || null,
                reviewedAt: now.slice(0, 10),
                tiers: field("tiers").split(/[,，]/),
                sources: field("sources")
                  .split(/\r?\n/)
                  .map((line) => {
                    const [url, ...label] = line.trim().split(/\s+/);
                    return { url, label: label.join(" ") || url.split("/")[2] };
                  }),
              };
          if (!pending && field("json")) {
            try {
              draft = {
                ...JSON.parse(field("json")),
                archivedAt: null,
                reviewedAt: now.slice(0, 10),
              };
            } catch {
              throw new AdminCommandInputError(
                "事件 JSON 格式错误，请检查后重试。",
              );
            }
          }
          const parsed = eventSchema.safeParse(draft);
          if (!parsed.success)
            throw new AdminCommandInputError(
              "请检查 " +
                parsed.error.issues.map((i) => i.path.join(".")).join("、") +
                "。来源须为白名单 HTTPS 原文，时间须为日期或 UTC，双语内容和范围必填。输入仍保留。",
            );
          eventId = parsed.data.id;
          if (records.some((e) => e.id === eventId))
            throw new AdminCommandInputError(
              "事件 ID 重复，请核对已发布及已归档记录。",
            );
          state.published.push(parsed.data);
        }
      }
      const values = {
        groupName: "tools",
        label: "额度重置",
        isPublic: false,
        valueText: JSON.stringify(state),
      };
      const saved = await tx.siteSetting.upsert({
        where,
        update: values,
        create: { ...where, ...values },
      });
      return {
        id: saved.id,
        eventId,
        recordVersion: settingsVersion([saved], [quotaKey]),
      };
    },
    audit: ({ input, data }) => ({
      action: "quota_reset_" + input.op,
      targetType: "site_settings",
      targetId: data.id,
      newValue: {
        settingKey: quotaKey,
        eventId: data.eventId,
        candidateId: input.field("candidateId") || null,
        version: data.recordVersion,
      },
    }),
    revalidatePaths: [
      "/admin/quota-resets",
      "/zh/tools/codex-reset",
      "/en/tools/codex-reset",
      "/zh/tools/antigravity-reset",
      "/en/tools/antigravity-reset",
    ],
    afterCommit: () => updateTag(PUBLIC_QUOTA_RESET_CACHE_TAG),
  });
  if (!result.ok) return { error: result.message };
  return { recordVersion: result.data.recordVersion };
}
