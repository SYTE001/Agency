import { requireUser } from "@/lib/auth";
import { can } from "@/lib/authorization";
import { PageHeader } from "@/components/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";
import { Card, CardContent } from "@/components/ui/card";
import { RestartTourButton } from "@/components/tour/restart-tour-button";

export default async function SettingsHelpPage() {
  const user = await requireUser();
  return (
    <div className="space-y-4 p-6">
      <PageHeader tourId="settings" title="Bantuan & Panduan" description="Kenali ruang kerja AgencyOS dan alur operasional agensi." />
      <SettingsNav active="help" canReadSettings={can(user.role, "setting", "read")} />
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="max-w-xl">
            <h2 className="text-sm font-semibold">Product Tour</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Jelajahi modul AgencyOS melalui panduan interaktif singkat. Panduan menyesuaikan hak akses Anda dan dapat ditutup kapan saja.</p>
            <p className="mt-2 text-xs text-muted-foreground">Mengulang panduan tidak mengubah status onboarding yang sudah tersimpan.</p>
          </div>
          <RestartTourButton />
        </CardContent>
      </Card>
    </div>
  );
}
