import { can } from "@/lib/authorization";
import type { Resource, Role } from "@/lib/constants";

export const PRODUCT_TOUR_VERSION = 1;
export type TourStatus = "started" | "dismissed" | "completed";

export type TourStep = {
  id: string;
  route: string;
  title: string;
  description: string;
  resource?: Resource;
  navigation?: boolean;
};

const STEPS: readonly TourStep[] = [
  { id: "overview", route: "/overview", title: "Selamat datang di AgencyOS", description: "Overview merangkum performa agensi, campaign aktif, jadwal LIVE, dan pekerjaan yang perlu ditindaklanjuti." },
  { id: "creators", route: "/creators", title: "Creators", description: "Temukan profil kreator, akun platform, metrik, dan status kerja sama dalam satu roster.", resource: "creator", navigation: true },
  { id: "brands", route: "/brands", title: "Brands", description: "Lihat brand klien, kontak utama, dan riwayat kerja sama untuk menjaga konteks setiap hubungan.", resource: "brand", navigation: true },
  { id: "products", route: "/products", title: "Products", description: "Telusuri katalog produk, SKU, harga, dan brand terkait sebelum menyiapkan campaign.", resource: "product", navigation: true },
  { id: "campaigns", route: "/campaigns", title: "Campaigns", description: "Pantau campaign dari perencanaan hingga pelaporan, termasuk kreator, target, dan progresnya.", resource: "campaign", navigation: true },
  { id: "content", route: "/content", title: "Content", description: "Ikuti alur konten dari brief dan draft, melalui revisi dan persetujuan, hingga publikasi.", resource: "content", navigation: true },
  { id: "live", route: "/live", title: "LIVE", description: "Lihat jadwal, kesiapan, dan hasil sesi LIVE. Gunakan kalender untuk memantau agenda siaran.", resource: "live", navigation: true },
  { id: "tasks", route: "/tasks", title: "Tasks", description: "Pantau penanggung jawab, prioritas, tenggat, dan status pekerjaan operasional tim.", resource: "task", navigation: true },
  { id: "finance", route: "/finance", title: "Finance", description: "Tinjau komisi, pembayaran kreator, dan settlement brand sesuai hak akses Anda.", resource: "finance", navigation: true },
  { id: "reports", route: "/reports", title: "Reports", description: "Pilih campaign untuk melihat ringkasan performa dan mengunduh laporan CSV.", resource: "report", navigation: true },
  { id: "settings", route: "/settings/help", title: "Settings & bantuan", description: "Ulangi Product Tour kapan saja melalui Bantuan & Panduan. Pengaturan tim dan agensi tersedia sesuai role Anda.", navigation: true },
];

export function getTourSteps(role: Role): TourStep[] {
  return STEPS.filter((step) => !step.resource || can(role, step.resource, "read"));
}

export type Rect = { left: number; top: number; width: number; height: number };

/** Prefer beside the target, then below/above; always keep the card on screen. */
export function positionTourCard(target: Rect, card: { width: number; height: number }, viewport: { width: number; height: number; left?: number; top?: number }) {
  const gap = 14;
  const margin = 12;
  const minX = (viewport.left ?? 0) + margin;
  const minY = (viewport.top ?? 0) + margin;
  const maxX = Math.max(minX, (viewport.left ?? 0) + viewport.width - card.width - margin);
  const maxY = Math.max(minY, (viewport.top ?? 0) + viewport.height - card.height - margin);
  const alignedX = Math.min(maxX, Math.max(minX, target.left));
  const alignedY = Math.min(maxY, Math.max(minY, target.top));
  const candidates = [
    { left: target.left + target.width + gap, top: alignedY },
    { left: target.left - card.width - gap, top: alignedY },
    { left: alignedX, top: target.top + target.height + gap },
    { left: alignedX, top: target.top - card.height - gap },
  ];
  const fallback = target.top - minY > maxY + card.height - target.top - target.height ? candidates[3] : candidates[2];
  const position = candidates.find((p) => p.left >= minX && p.left <= maxX && p.top >= minY && p.top <= maxY) ?? fallback;
  return { left: Math.min(maxX, Math.max(minX, position.left)), top: Math.min(maxY, Math.max(minY, position.top)) };
}
