"use client";

import { useRef, useState } from "react";
import { Eye, ImagePlus, Table2, X } from "lucide-react";
import { AdminButton } from "@/components/admin/AdminButton";
import { adminControlClassName } from "@/components/admin/admin-control";
import { previewArticleBody } from "./actions";

const table = "| 对比项 | 方案一 | 方案二 |\n| --- | --- | --- |\n| 价格 |  |  |\n| 说明 |  |  |";
const escapeLabel = (value: string) => value.replace(/[\\\]"]/g, "\\$&");

export default function ArticleBodyEditor({ initial, legacy }: { initial: string; legacy: boolean }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState("");
  const [replaceLegacy, setReplaceLegacy] = useState(false);
  const [changed, setChanged] = useState(false);
  const hasChanged = (value: string) => value.trim() !== initial.replace(/\r\n/g, "\n").trim();

  function choose(next?: File) {
    setError("");
    setPreview(null);
    setAlt("");
    setCaption("");
    if (next && (!next.size || next.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(next.type))) {
      setError("请选择不超过 5 MB 的 JPG、PNG 或 WebP 图片。");
      next = undefined;
    }
    setFile(next);
    area.current?.setCustomValidity(next ? "请先完成图片上传或取消插图。" : "");
  }

  function insert(text: string) {
    const input = area.current!;
    const at = input.selectionStart;
    const before = at && input.value.slice(at - 2, at) !== "\n\n" ? "\n\n" : "";
    input.setRangeText(before + text + "\n\n", at, at, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    setChanged(hasChanged(input.value));
    setPreview(null);
    if (preview === null) input.focus();
    else requestAnimationFrame(() => input.focus());
  }

  async function upload() {
    if (!file || !alt.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/admin/articles/images", {
        method: "POST", body: file, signal: AbortSignal.timeout(30000),
        headers: { "X-Image-Alt": encodeURIComponent(alt.trim()), "X-Image-Caption": encodeURIComponent(caption.trim()) },
      });
      if (response.status === 413) throw new Error("图片超过服务器上传限制，请压缩后重试。");
      const result = await response.json();
      if (!response.ok || !result.publicUrl) throw new Error(result.message || "上传失败，请重试。");
      const title = result.caption ? ' "' + escapeLabel(result.caption) + '"' : "";
      insert("![" + escapeLabel(result.altText) + "](" + result.publicUrl + title + ")");
      setLastUrl(result.publicUrl);
      choose();
    } catch (failure) {
      setError(failure instanceof Error && failure.constructor === Error && failure.message
        ? failure.message : "上传失败，正文已保留，请重试。");
    } finally {
      setBusy(false);
    }
  }

  function useCover() {
    const form = area.current!.form!;
    const fields = ["coverImageUrl", "ogImageUrl"].map(key => form.elements.namedItem(key) as HTMLInputElement);
    if (fields.some(field => field.value && field.value !== lastUrl) && !window.confirm("替换当前封面和 OG 图片？保存文章后生效。")) return;
    for (const field of fields) {
      field.value = lastUrl;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    setLastUrl("");
  }

  async function togglePreview() {
    if (preview !== null) return setPreview(null);
    setError("");
    setBusy(true);
    try {
      setPreview(await previewArticleBody(area.current!.value));
    } catch {
      setError("暂时无法预览，正文仍保留。请重新检查登录状态。");
    } finally {
      setBusy(false);
    }
  }

  return <div className="min-w-0 space-y-3">
    <label htmlFor="article-markdown" className="text-sm font-semibold text-admin-text-body">正文 Markdown</label>
    <div className="flex flex-wrap gap-2">
      <input ref={picker} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="选择正文图片"
        onChange={e => { choose(e.target.files?.[0]); e.target.value = ""; }} />
      <AdminButton type="button" variant="secondary" disabled={busy || !!file} onClick={() => picker.current?.click()}>
        <ImagePlus size={16} aria-hidden />上传图片
      </AdminButton>
      <AdminButton type="button" variant="secondary" disabled={busy || !!file} onClick={() => insert(table)}>
        <Table2 size={16} aria-hidden />插入表格
      </AdminButton>
      <AdminButton type="button" variant="secondary" disabled={busy || !!file || (legacy && !changed && !replaceLegacy)}
        aria-expanded={preview !== null} onClick={togglePreview}>
        <Eye size={16} aria-hidden />{preview !== null ? "返回编辑" : "预览正文"}
      </AdminButton>
    </div>
    {file && <div className="space-y-3 rounded-lg border border-admin-border p-4 text-sm text-admin-text-body"
      onKeyDown={e => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <p className="break-all">{file.name} · 请先裁掉个人信息，上传会清除图片元数据。</p>
      <label className="block">替代文字（必填）
        <input className={adminControlClassName + " block h-11 w-full"} autoFocus maxLength={180} value={alt} disabled={busy}
          onChange={e => setAlt(e.target.value)} placeholder="简要描述画面和关键操作" />
      </label>
      <label className="block">图注（可选）
        <input className={adminControlClassName + " block h-11 w-full"} maxLength={300} value={caption} disabled={busy}
          onChange={e => setCaption(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <AdminButton type="button" disabled={!alt.trim() || busy} onClick={upload}>{busy ? "正在上传…" : "上传并插入"}</AdminButton>
        <AdminButton type="button" variant="secondary" disabled={busy} onClick={() => choose()}><X size={16} aria-hidden />取消插图</AdminButton>
      </div>
    </div>}
    {error && <p role="alert" className="text-sm text-admin-text-body">{error}</p>}
    {lastUrl && !file && <div className="flex flex-wrap items-center gap-2 text-sm text-admin-text-body">
      <span role="status">已插入图片，保存文章后生效。</span>
      <AdminButton type="button" variant="secondary" disabled={busy} onClick={useCover}>用作封面和 OG 图</AdminButton>
    </div>}
    {legacy && <label className="block text-sm text-admin-text-body">
      <input name="replaceLegacyHtml" type="checkbox" required={changed} checked={replaceLegacy}
        onChange={e => setReplaceLegacy(e.target.checked)} /> 保存时用当前 Markdown 替换旧版 HTML 正文。请先确认正文完整，只改其他字段无需勾选。
    </label>}
    <textarea id="article-markdown" ref={area} name="bodyMarkdown" required={preview === null && legacy && (changed || replaceLegacy)} defaultValue={initial}
      className={adminControlClassName + " w-full min-h-[460px] resize-y font-mono leading-6"}
      onChange={e => setChanged(hasChanged(e.target.value))}
      hidden={preview !== null} readOnly={busy && !file}
      placeholder={"## 小标题\n\n正文段落...\n\n- 要点一\n- 要点二"} />
    {preview !== null && <div className="article-body min-w-0 rounded-lg border border-admin-border p-4 text-admin-text-body"
      aria-label="正文预览" dangerouslySetInnerHTML={{ __html: preview || "<p>还没有正文。</p>" }} />}
    <p className="text-sm text-admin-text-muted">JPG、PNG 或 WebP，每张最多 5 MB。可直接粘贴 Markdown 图片和表格。</p>
  </div>;
}
