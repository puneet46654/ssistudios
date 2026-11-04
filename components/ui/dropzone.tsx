'use client';

import type { ReactNode } from 'react';
import { useDropzone, type Accept } from 'react-dropzone';
import { UploadCloud } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Dropzone({
  onFiles,
  accept,
  multiple = true,
  maxSize,
  disabled,
  title = 'Drop files here or click to browse',
  hint,
  className,
  compact,
}: {
  onFiles: (files: File[]) => void;
  accept?: Accept;
  multiple?: boolean;
  maxSize?: number;
  disabled?: boolean;
  title?: ReactNode;
  hint?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    onDrop: (accepted) => accepted.length && onFiles(accepted),
    accept,
    multiple,
    maxSize,
    disabled,
  });

  return (
    <div className={className}>
      <div
        {...getRootProps()}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-surface text-center transition-colors hover:border-accent hover:bg-accent-soft/40',
          compact ? 'px-4 py-6' : 'px-6 py-12',
          isDragActive && 'border-accent bg-accent-soft',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <input {...getInputProps()} />
        <div className="mb-3 grid size-11 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05] text-accent">
          <UploadCloud className="size-5" />
        </div>
        <p className="text-sm font-medium text-fg">{isDragActive ? 'Release to add files' : title}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </div>
      {fileRejections.length > 0 && (
        <p className="mt-2 text-xs text-danger">
          {fileRejections.length} file(s) rejected: {fileRejections[0].errors[0]?.message}
        </p>
      )}
    </div>
  );
}
