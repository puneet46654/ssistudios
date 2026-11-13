'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { NAV_ITEMS } from '@/components/layout/nav';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge, PageHeader } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';

export default function ProfilePage() {
  const { user, hasAccess, logout } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!user) return null;

  const name = user.username.charAt(0).toUpperCase() + user.username.slice(1);
  const tools = NAV_ITEMS.filter((i) => i.href !== '/user-profile');

  return (
    <div className="ssi-rise space-y-4 sm:space-y-5 lg:space-y-6">
      <PageHeader title="Profile" description="Your SSI Studios account and the tools you can use." />

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <Card className="overflow-hidden">
          <div className="h-20 bg-[image:var(--ssi-gradient-45)]" />
          <CardBody className="-mt-10">
            <span className="grid size-20 place-items-center rounded-2xl border-4 border-surface bg-accent text-2xl font-semibold uppercase text-white shadow-card">
              {user.username.slice(0, 2)}
            </span>
            <h2 className="mt-3 text-lg font-semibold text-fg">{name}</h2>
            <p className="text-sm text-muted">@{user.username}</p>
            <div className="mt-3">
              <Badge tone="success">
                <ShieldCheck className="size-3.5" /> Team member
              </Badge>
            </div>
            <Button variant="secondary" className="mt-5 w-full" onClick={() => setConfirm(true)}>
              <LogOut /> Log out
            </Button>
          </CardBody>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Tool access" description="Tools enabled for your account." />
          <ul className="divide-y divide-border-soft">
            {tools.map(({ href, label, description, icon: Icon, access }) => {
              const allowed = hasAccess(access);
              return (
                <li key={href} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05] text-accent">
                    <Icon className="size-[18px]" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-fg">{label}</p>
                    <p className="text-[13px] text-muted">{description}</p>
                  </div>
                  {allowed ? (
                    <Link href={href} className="inline-flex items-center gap-1 text-[13px] font-medium text-success hover:underline">
                      <Check className="size-4" /> Enabled
                    </Link>
                  ) : (
                    <Badge>Not enabled</Badge>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title="Account & security" />
        <CardBody className="space-y-2 text-sm text-muted">
          <p>Your session is stored in a secure, HTTP-only cookie and stays signed in for 7 days on this device.</p>
          <p>To change your password or request access to more tools, contact your SSI administrator.</p>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirm}
        onClose={() => !leaving && setConfirm(false)}
        title="Log out?"
        description="You'll need to sign in again to use SSI Studios."
        confirmLabel="Log out"
        danger
        loading={leaving}
        onConfirm={async () => {
          setLeaving(true);
          await logout();
        }}
      />
    </div>
  );
}
