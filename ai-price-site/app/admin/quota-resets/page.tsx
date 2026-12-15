import { adminPrisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/admin-auth";
import { settingsVersion } from "../../../lib/admin-settings-version";
import {
  platforms,
  kinds,
  quotaKey,
  mergedEvents,
  readState,
  type QuotaResetEvent,
} from "../../../lib/quota-reset-tracker";
import { AdminActionForm } from "@/components/admin/AdminPermissions";
import { AdminBadge } from "@/components/admin/AdminBadge";
import { AdminCard, AdminPageHeader } from "@/components/admin/AdminCard";
import { AdminButton } from "@/components/admin/AdminButton";
import { AdminInput, AdminTextarea } from "@/components/admin/AdminInput";
import AdminSelect from "@/components/admin/AdminSelect";
import AdminAlert from "@/components/admin/AdminAlert";
import { saveQuota } from "./actions";

function CopyFields({ draft }: { draft?: QuotaResetEvent }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {(["title", "summary", "scopeNote"] as const).map((name, i) => (
        <div key={name} className="contents">
          <AdminInput
            label={["标题", "摘要", "适用范围与限制"][i]}
            name={name + "Zh"}
            defaultValue={draft?.[name].zh}
          />
          <AdminInput
            label={["Title", "Summary", "Scope and exclusions"][i]}
            name={name + "En"}
            defaultValue={draft?.[name].en}
          />
        </div>
      ))}
    </div>
  );
}
export default async function QuotaAdmin() {
  await requireAdmin("settings.manage");
  const rows = await adminPrisma.siteSetting.findMany({
    where: { settingKey: quotaKey },
  });
  const state = readState(rows[0]?.valueText),
    version = settingsVersion(rows, [quotaKey]);
  const pending = state.candidates.filter((c) => c.status === "pending");
  const versionField = (
    <input type="hidden" name="recordVersion" value={version} />
  );
  return (
    <div className="space-y-5 text-admin-text" key={version}>
      <AdminPageHeader
        eyebrow="内容管理"
        title="额度重置"
        description="核对官方原文、公告时间和适用范围。未说明的生效时间留空。"
      />
      <AdminCard>
        <h2>从 X 官方推文链接一键拉取入审（免 API Key）</h2>
        <AdminActionForm
          capability="settings.manage"
          action={saveQuota}
          className="mt-4 space-y-3"
        >
          {versionField}
          <AdminInput
            name="url"
            label="X 官方原帖链接"
            placeholder="https://x.com/…/status/…"
          />
          <AdminButton type="submit" name="op" value="import_x">
            拉取入审
          </AdminButton>
        </AdminActionForm>
      </AdminCard>
      <AdminCard>
        <h2>手动发布</h2>
        <AdminActionForm
          capability="settings.manage"
          action={saveQuota}
          className="mt-4 space-y-4"
        >
          {versionField}
          <AdminTextarea
            label="快速发布 · 粘贴完整事件 JSON 时忽略下方字段，核验日自动记为今天（UTC）"
            name="json"
            rows={2}
          />
          <div className="grid gap-3 md:grid-cols-2">
            <AdminSelect
              name="tool"
              label="平台"
              options={Object.entries(platforms).map(([value, p]) => ({
                value,
                label: p.name,
              }))}
            />
            <AdminSelect
              name="kind"
              label="事件类型"
              options={Object.entries(kinds).map(([value, k]) => ({
                value,
                label: k.zh,
              }))}
            />
            <AdminInput name="id" label="事件 ID（留空自动生成）" />
            <AdminInput name="tiers" label="适用档位（逗号分隔）" />
            <AdminInput
              name="announcedAtUtc"
              label="公告日期或 UTC 时间"
              placeholder="YYYY-MM-DD"
            />
            <AdminInput
              name="effectiveAtUtc"
              label="实际生效日期或 UTC 时间（可选）"
            />
          </div>
          <AdminInput name="authorName" label="作者名（可选）" />
          <AdminInput name="authorHandle" label="账号（不含 @，可选）" />
          <AdminTextarea name="evidenceQuote" label="英文原文（可选）" />
          <CopyFields />
          <AdminTextarea
            name="sources"
            label="官方原文（每行一条，网址后可空格追加来源名）"
          />
          <AdminButton type="submit" name="op" value="publish">
            发布事件
          </AdminButton>
        </AdminActionForm>
      </AdminCard>
      <h2>
        待审核 <AdminBadge>{pending.length}</AdminBadge>
      </h2>
      {!pending.length && (
        <AdminAlert title="暂无待审事件">
          {state.monitor.enabled
            ? "尚无新候选。"
            : "自动巡检未启用，当前为人工核验模式。"}
        </AdminAlert>
      )}
      {pending.map(({ candidateId, draft, detectedAtUtc, evidenceQuote }) => (
        <AdminCard key={candidateId}>
          <h3>
            {platforms[draft.tool].name} · {kinds[draft.kind].zh} ·{" "}
            {draft.tiers.join(" / ")}
          </h3>
          <p>
            发现 {detectedAtUtc} · 公告 {draft.announcedAtUtc} · 生效{" "}
            {draft.effectiveAtUtc ?? "未说明"}
          </p>
          <blockquote className="break-words">{evidenceQuote}</blockquote>
          {draft.sources.map((s, i) => (
            <a
              key={i}
              className="block break-all underline"
              target="_blank"
              rel="noopener noreferrer"
              href={s.url}
            >
              {s.label} · {s.url}
            </a>
          ))}
          <AdminActionForm
            capability="settings.manage"
            action={saveQuota}
            className="mt-4 space-y-3"
          >
            {versionField}
            <input name="candidateId" type="hidden" value={candidateId} />
            {draft.authorHandle && (
              <>
                <AdminSelect
                  name="kind"
                  label="核实事件类型"
                  options={Object.entries(kinds)
                    .reverse()
                    .map(([value, k]) => ({ value, label: k.zh }))}
                />
                <AdminInput
                  name="tiers"
                  label="适用档位"
                  defaultValue={draft.tiers.join(",")}
                />
                <AdminInput
                  name="effectiveAtUtc"
                  label="生效时间（UTC，可选）"
                />
              </>
            )}
            <CopyFields draft={draft} />
            <AdminButton name="op" type="submit" value="approve">
              批准发布
            </AdminButton>{" "}
            <AdminButton name="op" type="submit" value="reject">
              驳回
            </AdminButton>
          </AdminActionForm>
        </AdminCard>
      ))}
      <h2>发布与归档</h2>
      {mergedEvents(state, true).map((e) => (
        <AdminCard key={e.id}>
          <AdminActionForm
            capability="settings.manage"
            action={saveQuota}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            {versionField}
            <input type="hidden" name="id" value={e.id} />
            <span>
              {platforms[e.tool].name} · {e.title.zh} · {e.reviewedAt}
            </span>
            <AdminBadge>{e.archivedAt ? "已归档" : "已发布"}</AdminBadge>
            <AdminButton
              type="submit"
              name="op"
              value={e.archivedAt ? "restore" : "archive"}
            >
              {e.archivedAt ? "恢复" : "归档"}
            </AdminButton>
          </AdminActionForm>
        </AdminCard>
      ))}
    </div>
  );
}
