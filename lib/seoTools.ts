// SEO content for the public tool pages (one page per search intent).
// The `slug` doubles as the URL path (/compress-pdf) and the converter task id.

export type ToolGroup = 'pdf' | 'image' | 'media';

export interface SeoTool {
  slug: string;
  group: ToolGroup;
  /** <title> (≤ 60 chars before the site suffix) */
  title: string;
  h1: string;
  /** meta description (≤ 160 chars) */
  description: string;
  keywords: string[];
  intro: string;
  steps: [string, string, string];
  faqs: { q: string; a: string }[];
  related: string[];
}

const PRIVACY_FAQ = {
  q: 'Are my files uploaded to a server?',
  a: 'No. SSI Studios converts files right in your browser, so your documents, photos and videos never leave your device. That makes it fast and private.',
};
const FREE_FAQ = {
  q: 'Is SSI Studios free to use?',
  a: 'Yes. All SSI Studios converters by SS Innovations are free, with no sign-up, no watermarks and no daily limits.',
};

export const SEO_TOOLS: SeoTool[] = [
  // ---------- PDF ----------
  {
    slug: 'pdf-converter',
    group: 'pdf',
    title: 'Free PDF Converter Online',
    h1: 'Free online PDF converter',
    description: 'Convert to and from PDF for free with SSI Studios: JPG to PDF, PDF to JPG, merge, split, compress PDF and PDF to text. Private and fast.',
    keywords: ['pdf converter', 'free pdf converter', 'online pdf converter', 'convert pdf', 'ssi pdf converter'],
    intro:
      'Every PDF tool you need in one place: turn images into a PDF, export PDF pages as JPG or PNG, merge and split documents, shrink file size and pull out the text. Everything runs in your browser.',
    steps: ['Drop your PDF or images onto the page.', 'Pick what you want to do and adjust the options.', 'Download the result instantly.'],
    faqs: [
      { q: 'What can I convert with the SSI Studios PDF converter?', a: 'Images (JPG, PNG, WebP, HEIC and more) to PDF, PDF pages to JPG or PNG, PDF to text, Excel/CSV and text files, plus merge, split and compress tools.' },
      PRIVACY_FAQ,
      FREE_FAQ,
    ],
    related: ['compress-pdf', 'merge-pdf', 'jpg-to-pdf', 'pdf-to-jpg'],
  },
  {
    slug: 'compress-pdf',
    group: 'pdf',
    title: 'Compress PDF — Reduce PDF File Size Online',
    h1: 'Compress PDF files',
    description: 'Reduce PDF file size for email and upload portals. Lossless or strong compression, free and private with SSI Studios.',
    keywords: ['compress pdf', 'reduce pdf size', 'pdf compressor', 'shrink pdf', 'make pdf smaller'],
    intro: 'Make PDFs small enough to email or upload. Choose lossless compression to keep text selectable, or strong compression for the smallest file.',
    steps: ['Drop one or more PDFs.', 'Choose Recommended (lossless) or Strong compression.', 'Download the smaller PDFs and see how much you saved.'],
    faqs: [
      { q: 'Will compressing my PDF reduce its quality?', a: 'Recommended mode is lossless — text, vectors and images stay identical. Strong mode re-saves pages as images to get much smaller files.' },
      PRIVACY_FAQ,
      FREE_FAQ,
    ],
    related: ['merge-pdf', 'split-pdf', 'pdf-to-jpg', 'compress-image'],
  },
  {
    slug: 'merge-pdf',
    group: 'pdf',
    title: 'Merge PDF — Combine PDF Files Online',
    h1: 'Merge PDF files',
    description: 'Combine multiple PDFs into one document in the order you want. Free, fast and private PDF merger by SSI Studios.',
    keywords: ['merge pdf', 'combine pdf', 'join pdf', 'pdf merger', 'merge pdf files'],
    intro: 'Join reports, scans and forms into a single PDF. Drag files into the right order, then merge with one click.',
    steps: ['Add the PDFs you want to combine.', 'Drag them into the order you want.', 'Merge and download one PDF.'],
    faqs: [{ q: 'Is there a limit on how many PDFs I can merge?', a: 'No fixed limit — it depends only on your device memory.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['split-pdf', 'compress-pdf', 'jpg-to-pdf', 'pdf-converter'],
  },
  {
    slug: 'split-pdf',
    group: 'pdf',
    title: 'Split PDF — Extract Pages from a PDF',
    h1: 'Split PDF and extract pages',
    description: 'Split a PDF into separate files or extract page ranges like 1-3, 5, 8-10. Free online PDF splitter by SSI Studios.',
    keywords: ['split pdf', 'extract pdf pages', 'pdf splitter', 'separate pdf pages', 'cut pdf'],
    intro: 'Pull out the pages you need, split by ranges, or save every page as its own PDF.',
    steps: ['Drop a PDF to see its page count.', 'Type the pages or ranges you want (e.g. 1-3, 5).', 'Download the extracted pages.'],
    faqs: [{ q: 'Can I split every page into a separate file?', a: 'Yes — choose “one file per page” and download them all as a ZIP.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['merge-pdf', 'compress-pdf', 'pdf-to-jpg', 'pdf-converter'],
  },
  {
    slug: 'pdf-to-jpg',
    group: 'pdf',
    title: 'PDF to JPG — Convert PDF Pages to Images',
    h1: 'Convert PDF to JPG',
    description: 'Turn PDF pages into high-quality JPG or PNG images at up to 300 DPI. Free and private PDF to image converter by SSI Studios.',
    keywords: ['pdf to jpg', 'pdf to image', 'pdf to png', 'convert pdf to jpg', 'pdf to jpeg'],
    intro: 'Export every page — or just the ones you choose — as crisp JPG or PNG images for slides, chats and websites.',
    steps: ['Drop a PDF.', 'Pick JPG or PNG and the resolution.', 'Download the images (or all of them as a ZIP).'],
    faqs: [{ q: 'What resolution are the images?', a: '300 DPI by default for print-quality results; you can lower it for smaller files.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['jpg-to-pdf', 'compress-image', 'split-pdf', 'pdf-converter'],
  },
  {
    slug: 'jpg-to-pdf',
    group: 'pdf',
    title: 'JPG to PDF — Convert Images to PDF',
    h1: 'Convert JPG to PDF',
    description: 'Combine photos and scans (JPG, PNG, WebP, HEIC) into one PDF. Choose page size and order. Free JPG to PDF converter by SSI Studios.',
    keywords: ['jpg to pdf', 'image to pdf', 'png to pdf', 'photo to pdf', 'convert jpg to pdf'],
    intro: 'Turn phone photos, scans and screenshots into a clean, shareable PDF — one image per page, in the order you choose.',
    steps: ['Add your images.', 'Arrange them and pick a page size.', 'Create and download your PDF.'],
    faqs: [{ q: 'Which image formats can I use?', a: 'JPG, PNG, WebP, GIF, BMP, SVG and HEIC (where your browser can decode it).' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['pdf-to-jpg', 'merge-pdf', 'compress-pdf', 'compress-image'],
  },
  {
    slug: 'pdf-to-text',
    group: 'pdf',
    title: 'PDF to Text — Extract Text from PDF',
    h1: 'Extract text from PDF',
    description: 'Copy all the text out of a PDF into a .txt file in seconds. Free, private PDF to text converter by SSI Studios.',
    keywords: ['pdf to text', 'extract text from pdf', 'pdf to txt', 'copy text from pdf'],
    intro: 'Get the text layer of any PDF as plain text, ready to paste into emails, documents or spreadsheets.',
    steps: ['Drop a PDF.', 'We extract the text from every page.', 'Download the .txt file.'],
    faqs: [{ q: 'Does it work with scanned PDFs?', a: 'Scanned PDFs are images without a text layer, so there is no text to extract. You will see a clear message if that is the case.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['pdf-converter', 'text-to-pdf', 'split-pdf'],
  },
  {
    slug: 'text-to-pdf',
    group: 'pdf',
    title: 'Text to PDF — Convert TXT and Markdown to PDF',
    h1: 'Convert text to PDF',
    description: 'Turn .txt, Markdown or HTML files into neat PDFs with your choice of page size, font and margins. Free with SSI Studios.',
    keywords: ['text to pdf', 'txt to pdf', 'markdown to pdf', 'html to pdf'],
    intro: 'Create clean, printable PDFs from plain text, Markdown or HTML files.',
    steps: ['Drop your text files.', 'Pick page size, font and margins.', 'Download the PDFs.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['pdf-to-text', 'pdf-converter', 'merge-pdf'],
  },
  {
    slug: 'excel-to-csv',
    group: 'pdf',
    title: 'Excel to CSV — Convert XLSX, CSV and JSON',
    h1: 'Convert Excel, CSV and JSON',
    description: 'Convert spreadsheets between XLSX, XLS, CSV, TSV, JSON, ODS and HTML. Excel-friendly UTF-8 CSV. Free with SSI Studios.',
    keywords: ['excel to csv', 'csv to excel', 'xlsx to csv', 'json to excel', 'spreadsheet converter'],
    intro: 'Switch spreadsheets between formats in one step — every sheet or just the first, with accents and ₹ symbols kept intact.',
    steps: ['Drop your spreadsheet files.', 'Choose the output format.', 'Download the converted files.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['pdf-converter', 'text-to-pdf'],
  },

  // ---------- Image ----------
  {
    slug: 'image-converter',
    group: 'image',
    title: 'Image Converter — PNG, JPG, WebP, HEIC, ICO',
    h1: 'Free online image converter',
    description: 'Convert images between JPG, PNG, WebP, AVIF, BMP, ICO and PDF — including iPhone HEIC photos. Full quality by default. Free with SSI Studios.',
    keywords: ['image converter', 'png to jpg', 'jpg to png', 'webp to jpg', 'heic to jpg', 'convert image'],
    intro: 'Change any image to the format you need at full quality. Resize, rotate and batch-convert in one go.',
    steps: ['Drop your images.', 'Choose the output format.', 'Download individually or as a ZIP.'],
    faqs: [{ q: 'Will converting reduce quality?', a: 'No — quality is set to 100% by default, and lossless formats like PNG stay lossless.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['compress-image', 'resize-image', 'jpg-to-pdf'],
  },
  {
    slug: 'compress-image',
    group: 'image',
    title: 'Compress Image — Reduce JPG and PNG Size',
    h1: 'Compress images',
    description: 'Shrink JPG, PNG and WebP images for websites, email and upload portals — even fit under a target size like 200 KB. Free with SSI Studios.',
    keywords: ['compress image', 'reduce image size', 'compress jpg', 'image compressor', 'resize image to 200kb'],
    intro: 'Get images small enough for any form or website. Pick a preset or set a target size and we find the best quality that fits.',
    steps: ['Drop your images.', 'Choose a preset or a target size (e.g. under 200 KB).', 'Download and see the savings.'],
    faqs: [{ q: 'Can I compress an image to a specific size?', a: 'Yes — set “Fit under” to a size like 100 KB or 2 MB and SSI Studios finds the best quality that fits.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['image-converter', 'resize-image', 'compress-pdf'],
  },
  {
    slug: 'resize-image',
    group: 'image',
    title: 'Resize Image — Change Width and Height',
    h1: 'Resize images',
    description: 'Resize photos by pixels or percentage, keep the aspect ratio, rotate and flip. Batch resize free with SSI Studios.',
    keywords: ['resize image', 'image resizer', 'change image size', 'resize photo'],
    intro: 'Set exact dimensions or scale by percent for social media, print or the web — for one photo or hundreds.',
    steps: ['Drop your images.', 'Enter the new size or percentage.', 'Download the resized images.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['compress-image', 'image-converter'],
  },

  // ---------- Video & audio ----------
  {
    slug: 'video-converter',
    group: 'media',
    title: 'Video Converter — Convert to MP4, MOV, WebM',
    h1: 'Free online video converter',
    description: 'Convert videos to MP4, MOV, WebM, MKV, AVI or GIF at original quality. Plays in PowerPoint and WhatsApp. Free with SSI Studios.',
    keywords: ['video converter', 'mp4 converter', 'convert video to mp4', 'mov to mp4', 'mkv to mp4'],
    intro: 'Make any video play anywhere. Convert to MP4 for presentations and messaging without losing quality.',
    steps: ['Drop your videos.', 'Choose MP4 or another format.', 'Download the converted videos.'],
    faqs: [{ q: 'Is the quality kept?', a: 'Yes — by default SSI Studios keeps the original quality, copying the video stream without re-encoding when possible.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['compress-video', 'extract-audio', 'video-to-gif'],
  },
  {
    slug: 'compress-video',
    group: 'media',
    title: 'Compress Video — Shrink MP4 for WhatsApp and Email',
    h1: 'Compress videos',
    description: 'Reduce video file size for WhatsApp (under 16 MB), email and uploads. Presets or a target size. Free video compressor by SSI Studios.',
    keywords: ['compress video', 'reduce video size', 'video compressor', 'compress video for whatsapp', 'compress mp4'],
    intro: 'Send big videos anywhere. Pick WhatsApp, Email or Presentation, or set an exact size limit.',
    steps: ['Drop your videos.', 'Pick a preset or a target size.', 'Download the smaller videos.'],
    faqs: [{ q: 'Can I compress a video to fit WhatsApp?', a: 'Yes — the WhatsApp preset targets MP4 at 720p under 16 MB.' }, PRIVACY_FAQ, FREE_FAQ],
    related: ['video-converter', 'extract-audio', 'compress-image'],
  },
  {
    slug: 'extract-audio',
    group: 'media',
    title: 'Video to MP3 — Extract Audio from Video',
    h1: 'Extract audio from video',
    description: 'Pull the soundtrack out of any video as MP3, WAV, AAC, OGG, FLAC or Opus. Free video to MP3 converter by SSI Studios.',
    keywords: ['video to mp3', 'extract audio from video', 'mp4 to mp3', 'audio extractor'],
    intro: 'Save the audio from recordings, webinars and clips in the format you need.',
    steps: ['Drop your videos.', 'Choose MP3 or another audio format.', 'Download the audio files.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['audio-converter', 'video-converter', 'compress-video'],
  },
  {
    slug: 'video-to-gif',
    group: 'media',
    title: 'Video to GIF — Make a GIF from a Clip',
    h1: 'Convert video to GIF',
    description: 'Turn a video clip into an animated GIF — trim, set size and frame rate. Free GIF maker by SSI Studios.',
    keywords: ['video to gif', 'mp4 to gif', 'gif maker', 'make gif from video'],
    intro: 'Create lightweight animated GIFs for chats, slides and documentation.',
    steps: ['Drop a video.', 'Trim it and choose the size.', 'Download your GIF.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['video-converter', 'compress-video'],
  },
  {
    slug: 'trim-video',
    group: 'media',
    title: 'Trim Video — Cut a Clip Online',
    h1: 'Trim videos',
    description: 'Cut the start and end of a video without losing quality. Free, private online video trimmer by SSI Studios.',
    keywords: ['trim video', 'cut video', 'video trimmer', 'cut mp4 online', 'shorten video'],
    intro: 'Keep just the part you need — set a start and end time and save the clip in its original quality.',
    steps: ['Drop a video.', 'Set the start and end time.', 'Download the trimmed clip.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['compress-video', 'video-to-gif', 'video-converter'],
  },
  {
    slug: 'audio-converter',
    group: 'media',
    title: 'Audio Converter — MP3, WAV, AAC, FLAC',
    h1: 'Free online audio converter',
    description: 'Convert audio between MP3, WAV, AAC (M4A), OGG, FLAC and Opus at the highest quality. Free with SSI Studios.',
    keywords: ['audio converter', 'wav to mp3', 'm4a to mp3', 'mp3 converter', 'flac to mp3'],
    intro: 'Switch audio files to the format your device or app needs, without losing quality.',
    steps: ['Drop your audio files.', 'Choose the output format.', 'Download the converted audio.'],
    faqs: [PRIVACY_FAQ, FREE_FAQ],
    related: ['extract-audio', 'video-converter'],
  },
];

export const SEO_TOOL_MAP = new Map(SEO_TOOLS.map((t) => [t.slug, t]));
export const TOOL_GROUPS: { id: ToolGroup; label: string }[] = [
  { id: 'pdf', label: 'PDF & documents' },
  { id: 'image', label: 'Images' },
  { id: 'media', label: 'Video & audio' },
];
export const PUBLIC_TOOL_PATHS = SEO_TOOLS.map((t) => `/${t.slug}`);
