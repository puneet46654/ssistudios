import { Award, LayoutDashboard, QrCode, RefreshCw, UserRound, type LucideIcon } from 'lucide-react';
import type { UserAccess } from '@/lib/auth';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  access?: keyof UserAccess;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, access: 'dashboard', description: 'Overview and quick access' },
  { label: 'Certificates', href: '/certificates', icon: Award, access: 'certificateEditor', description: 'Manage and generate training certificates' },
  { label: 'Converter', href: '/converter', icon: RefreshCw, description: 'Convert images, videos and documents in your browser' },
  { label: 'QR Code', href: '/qr-code', icon: QrCode, description: 'Turn any link into a QR code' },
  { label: 'Profile', href: '/user-profile', icon: UserRound, access: 'settings', description: 'Your account and preferences' },
];
