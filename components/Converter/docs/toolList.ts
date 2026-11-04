import { Combine, FileImage, FileSpreadsheet, FileType2, Images, Minimize2, Scissors, Type, type LucideIcon } from 'lucide-react';

export type DocTool = 'img2pdf' | 'pdf2img' | 'merge' | 'split' | 'compress' | 'pdf2txt' | 'sheet' | 'txt2pdf';

export const DOC_TOOLS: { value: DocTool; label: string; icon: LucideIcon; blurb: string }[] = [
  { value: 'img2pdf', label: 'Images → PDF', icon: FileImage, blurb: 'Combine photos or scans into one PDF' },
  { value: 'pdf2img', label: 'PDF → Images', icon: Images, blurb: 'Export pages as PNG, JPEG or WebP' },
  { value: 'merge', label: 'Merge PDFs', icon: Combine, blurb: 'Join several PDFs in your order' },
  { value: 'split', label: 'Split / Extract', icon: Scissors, blurb: 'Pull out pages or split into files' },
  { value: 'compress', label: 'Compress PDF', icon: Minimize2, blurb: 'Optimise or downsample to shrink size' },
  { value: 'pdf2txt', label: 'PDF → Text', icon: Type, blurb: 'Extract the text layer' },
  { value: 'sheet', label: 'Spreadsheets', icon: FileSpreadsheet, blurb: 'Excel, CSV, ODS, JSON, HTML' },
  { value: 'txt2pdf', label: 'Text → PDF', icon: FileType2, blurb: 'TXT, Markdown or HTML to PDF' },
];

export const isDocTool = (v: string | null): v is DocTool => !!v && DOC_TOOLS.some((t) => t.value === v);
