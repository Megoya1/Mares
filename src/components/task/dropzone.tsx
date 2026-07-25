'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, ImageIcon, Trash, Upload } from '@/components/ui/icons';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { useOffline } from '@/components/offline-provider';
import { getQueuedBlobUrl, queueFiles, removeQueuedFile } from '@/lib/data/repo';
import { bytesToSize, cn } from '@/lib/utils';
import type { DeliverableSpec, SubmissionFile } from '@/types/database';

const MAX_BYTES = 50 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  svg: ['image/svg+xml'],
  pdf: ['application/pdf'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  mp4: ['video/mp4'],
};

function acceptAttribute(spec: DeliverableSpec): string {
  const exts = spec.accepts ?? ['png', 'jpg', 'pdf'];
  const mimes = exts.flatMap((ext) => MIME_BY_EXT[ext] ?? []);
  return [...exts.map((e) => `.${e}`), ...mimes].join(',');
}

function isAllowed(file: File, spec: DeliverableSpec): boolean {
  const exts = spec.accepts;
  if (!exts || exts.length === 0) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (exts.includes(ext)) return true;
  // Some exports carry the right MIME with an odd extension.
  return exts.some((allowed) => (MIME_BY_EXT[allowed] ?? []).includes(file.type));
}

/* -------------------------------------------------------------------------- */
/* Thumbnail                                                                  */
/* -------------------------------------------------------------------------- */

function Thumb({ file }: { file: SubmissionFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const created = useRef<string | null>(null);

  // Preview straight from the queued blob, so it works with no network at all.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (!file.mime.startsWith('image/')) return;
      const objectUrl = await getQueuedBlobUrl(file.storage_path);
      if (cancelled) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        return;
      }
      created.current = objectUrl;
      setUrl(objectUrl);
    })();

    return () => {
      cancelled = true;
      if (created.current) URL.revokeObjectURL(created.current);
    };
  }, [file.storage_path, file.mime]);

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={file.name}
        className="size-11 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-[var(--hairline)]"
      />
    );
  }

  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-sunken text-subtle">
      {file.mime.startsWith('image/') ? (
        <ImageIcon className="size-[18px]" />
      ) : (
        <FileText className="size-[18px]" />
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Dropzone                                                                   */
/* -------------------------------------------------------------------------- */

export function Dropzone({
  taskId,
  spec,
  files,
  disabled = false,
}: {
  taskId: string;
  spec: DeliverableSpec;
  files: SubmissionFile[];
  disabled?: boolean;
}) {
  const { toast } = useToast();
  const { online } = useOffline();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  const accept = acceptAttribute(spec);
  const expected = spec.count ?? 1;

  const ingest = useCallback(
    async (incoming: FileList | File[]) => {
      const candidates = Array.from(incoming);
      const accepted: File[] = [];
      const rejected: string[] = [];

      for (const file of candidates) {
        if (file.size > MAX_BYTES) {
          rejected.push(`${file.name} — أكبر من ٥٠ ميجابايت`);
          continue;
        }
        if (!isAllowed(file, spec)) {
          rejected.push(`${file.name} — صيغة غير مقبولة`);
          continue;
        }
        accepted.push(file);
      }

      if (rejected.length > 0) {
        toast({
          tone: 'error',
          title: 'بعض الملفات لم تُقبل',
          body: rejected.slice(0, 2).join(' · '),
          duration: 6000,
        });
      }

      if (accepted.length === 0) return;

      setBusy(true);
      await queueFiles(taskId, accepted);
      setBusy(false);

      toast({
        tone: online ? 'success' : 'offline',
        title: online ? 'تم إرفاق الملفات' : 'الملفات في قائمة الإرسال',
        body: online
          ? `${accepted.length} ملف جاهز للتسليم.`
          : 'محفوظة على جهازك وتُرسل تلقائيًا عند عودة الاتصال.',
      });
    },
    [taskId, spec, toast, online],
  );

  return (
    <div>
      {/* ------------------------------------------------------------- zone */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (disabled) return;
          if (event.dataTransfer.files.length > 0) void ingest(event.dataTransfer.files);
        }}
        className={cn(
          'relative rounded-2xl border border-dashed border-line-strong bg-sunken/60 px-5 py-8 text-center transition-all',
          dragging && 'dropzone-active',
          disabled && 'pointer-events-none opacity-55',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={expected > 1}
          accept={accept}
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            if (event.target.files) void ingest(event.target.files);
            event.target.value = '';
          }}
        />

        <motion.span
          animate={dragging ? { scale: 1.08 } : { scale: 1 }}
          className={cn(
            'mx-auto grid size-12 place-items-center rounded-2xl transition-colors',
            dragging ? 'bg-brand-500/20 text-brand-400' : 'bg-raised text-subtle',
          )}
        >
          <Upload className="size-[22px]" />
        </motion.span>

        <p className="mt-3.5 text-[14px] font-medium text-fg">
          {dragging ? 'أفلت الملفات هنا' : 'اسحب ملفاتك أو'}{' '}
          {!dragging ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="font-semibold text-brand-400 underline decoration-brand-400/40 underline-offset-4 hover:decoration-brand-400"
            >
              اخترها من جهازك
            </button>
          ) : null}
        </p>

        <p className="mt-2 text-[11.5px] leading-5 text-subtle">
          {(spec.accepts ?? ['png', 'jpg', 'pdf']).map((e) => e.toUpperCase()).join(' · ')} — حتى ٥٠
          ميجابايت
          {spec.dimensions ? ` · المقاس المطلوب ${spec.dimensions}` : ''}
        </p>

        {!online ? (
          <p className="mt-3 inline-flex rounded-full bg-warn-500/12 px-3 py-1 text-[11px] text-warn-400">
            بدون اتصال — سيُحفظ الملف على جهازك ويُرسل لاحقًا
          </p>
        ) : null}

        {busy ? (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-canvas/60 backdrop-blur-sm">
            <div className="size-6 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
          </div>
        ) : null}
      </div>

      {/* ------------------------------------------------------------ files */}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[12px] text-subtle">
          <span className="num">{files.length}</span> من <span className="num">{expected}</span> ملف
          مطلوب
        </p>
        {files.length >= expected ? <Badge tone="success">العدد مكتمل</Badge> : null}
      </div>

      <AnimatePresence initial={false}>
        {files.length > 0 ? (
          <motion.ul layout className="mt-2.5 space-y-2">
            {files.map((file) => (
              <motion.li
                key={file.storage_path}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2.5 hairline"
              >
                <Thumb file={file} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-fg">{file.name}</span>
                  <span className="num mt-0.5 block text-[11px] text-subtle">
                    {bytesToSize(file.size)}
                  </span>
                </span>
                {!disabled ? (
                  <button
                    type="button"
                    onClick={() => void removeQueuedFile(taskId, file.storage_path)}
                    aria-label={`إزالة ${file.name}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle transition-colors hover:bg-danger-500/12 hover:text-danger-400"
                  >
                    <Trash className="size-4" />
                  </button>
                ) : null}
              </motion.li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
