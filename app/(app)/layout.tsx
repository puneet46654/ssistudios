import AppFrame from '@/components/layout/AppFrame';

// One shared frame for the whole workspace: the sidebar and session stay mounted while
// moving between Dashboard, Certificates, Converter, QR Code and Profile, so only the page swaps.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
