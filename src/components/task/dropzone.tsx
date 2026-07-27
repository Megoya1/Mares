'use client';

import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, ImageIcon, Trash, Upload } from '@/components/ui/icons';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { removeFile, uploadFiles } from '@/lib/data/repo';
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

/**
 * Previews for files picked in this session.
 *
 * Deliberately memory-only. The file is already in storage the moment it lands
 * here, so persisting a second copy on the device to draw a 44-pixel thumbnail
 * would be paying for the same bytes twice. Reload the page and the thumbnail
 * becomes an icon — which is the correct trade for a file that is safely
 * uploaded.
 */
const sessionPreviews = new Map<string, string>();

function Thumb({ file }: { file: SubmissionFile }) {
  const url = sessionPreviews.get(file.storage_path);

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
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(
    null,
  );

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

      setProgress({ done: 0, total: accepted.length, name: accepted[0]?.name ?? '' });

      const result = await uploadFiles(taskId, accepted, (done, total, name) =>
        setProgress({ done, total, name }),
      );

      // Match previews to the descriptors the upload actually produced, in order.
      result.uploaded.forEach((descriptor, index) => {
        const source = accepted[index];
        if (source?.type.startsWith('image/')) {
          sessionPreviews.set(descriptor.storage_path, URL.createObjectURL(source));
        }
      });

      setProgress(null);

      if (result.failed.length > 0) {
        toast({
          tone: 'error',
          title: `${result.failed.length} ملف لم يُرفع`,
          body: `${result.failed[0]?.name ?? ''} — ${result.failed[0]?.error ?? ''}. أعد المحاولة.`,
          duration: 8000,
        });
      }

      if (result.uploaded.length > 0) {
        toast({
          tone: 'success',
          title: 'تم الرفع',
          body: `${result.uploaded.length} ملف محفوظ ومربوط بتسليمك.`,
        });
      }
    },
    [taskId, spec, toast],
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
            dragging ? 'bg-accent/20 text-accent-ink' : 'bg-raised text-subtle',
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
              className="font-semibold text-accent-ink underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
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

        {progress ? (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-canvas/70 px-6 backdrop-blur-sm">
            <div className="w-full max-w-[16rem] text-center">
              <p className="truncate text-[12.5px] font-medium text-fg">
                {progress.name || 'اكتمل الرفع'}
              </p>
              <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-line-strong">
                <motion.div
                  className="h-full rounded-full bg-accent"
                  animate={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }}
                  transition={{ ease: 'easeOut', duration: 0.25 }}
                />
              </div>
              <p className="mt-2 text-[11px] text-subtle">
                <span className="num">{progress.done}</span> من{' '}
                <span className="num">{progress.total}</span>
              </p>
            </div>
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
                    onClick={() => void removeFile(taskId, file.storage_path)}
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
