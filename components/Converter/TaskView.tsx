'use client';

/** Client-only (loaded with ssr: false): renders the workspace for one task. */
import type { JSX } from 'react';
import type { TaskSlug } from './tasks';
import { CompressImageTask, ConvertImageTask, ImagesToPdfTask, ResizeImageTask } from './tasks/ImageTasks';
import { CompressPdfTask, ExcelCsvTask, MergePdfTask, PdfToImageTask, PdfToTextTask, SplitPdfTask, TextToPdfTask } from './tasks/DocTasks';
import { CompressVideoTask, ConvertAudioTask, ConvertVideoTask, ExtractAudioTask, TrimVideoTask, VideoToGifTask } from './tasks/MediaTasks';

const VIEWS: Record<TaskSlug, (p: { takeInitial: () => File[] }) => JSX.Element> = {
  'compress-image': CompressImageTask,
  'image-converter': ConvertImageTask,
  'resize-image': ResizeImageTask,
  'jpg-to-pdf': ImagesToPdfTask,
  'compress-pdf': CompressPdfTask,
  'merge-pdf': MergePdfTask,
  'split-pdf': SplitPdfTask,
  'pdf-to-jpg': PdfToImageTask,
  'pdf-to-text': PdfToTextTask,
  'excel-to-csv': ExcelCsvTask,
  'text-to-pdf': TextToPdfTask,
  'compress-video': CompressVideoTask,
  'video-converter': ConvertVideoTask,
  'extract-audio': ExtractAudioTask,
  'video-to-gif': VideoToGifTask,
  'trim-video': TrimVideoTask,
  'audio-converter': ConvertAudioTask,
};

export default function TaskView({ slug, takeInitial }: { slug: TaskSlug; takeInitial: () => File[] }) {
  const View = VIEWS[slug];
  return <View takeInitial={takeInitial} />;
}
