import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Calendar,
  CreditCard,
  ExternalLink,
  Home,
  Loader2,
  LogIn,
  LogOut,
  Package,
  RefreshCw,
  User,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah, toArray } from "../../../hooks/Usevillaquery";
import { countNights, stayLabel } from "../../../hooks/stay";
import {
  ADMIN_BOOKING_PATH,
  STATUS_LABEL as BASE_STATUS_LABEL,
  bookingFields,
  canCancel,
  canCheckIn,
  canComplete,
  useCancelBooking,
  useCheckInBooking,
  useCompleteBooking,
} from "../../../hooks/useBooking";
import "../../../assets/styles/villa.css";
import "../../../assets/styles/booking.css";

const STATUS_LABEL = {
  ...BASE_STATUS_LABEL,
  partially_paid: "Sebagian (DP)",
  pending: "Menunggu bayar",
  paid: "Lunas",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};

const ACTIONS = {
  checkIn: {
    label: "Check-in Tamu",
    icon: LogIn,
    can: canCheckIn,
    title: "Check-in tamu?",
    text: "Catat bahwa tamu sudah tiba dan check-in di villa.",
  },
  complete: {
    label: "Check-out Tamu",
    icon: LogOut,
    can: canComplete,
    title: "Check-out tamu?",
    text: "Catat bahwa tamu sudah check-out dan selesaikan pemesanan ini.",
  },
  cancel: {
    label: "Batalkan Booking",
    icon: Ban,
    can: canCancel,
    title: "Batalkan pemesanan?",
    text: "Pemesanan yang masih menunggu pembayaran akan dibatalkan dan tanggalnya dibuka kembali.",
  },
};

const humanize = (s) =>
  String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

const formatDate = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString(
        "id-ID",
        { day: "numeric", month: "short", year: "numeric" },
      )
    : "-";

const formatDateTime = (iso) => {
  if (!iso || String(iso).startsWith("0001-01-01")) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function StatusBadge({ status }) {
  const key = String(status ?? "").toLowerCase();
  const label = STATUS_LABEL[key] ?? humanize(key) ?? "-";
  return (
    <span className="va-status" data-status={key}>
      {label}
    </span>
  );
}

function InfoRow({ label, value, bold = false }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: "1rem",
        fontSize: "0.9rem",
      }}
    >
      <span className="va-muted" style={{ flexShrink: 0 }}>
        {label}
      </span>
      <span
        style={{
          textAlign: "right",
          fontWeight: bold ? 700 : 500,
          wordBreak: "break-word",
        }}
      >
        {value ?? "-"}
      </span>
    </div>
  );
}

export default function AdminBookingDetail() {
  const { id } = useParams();
  const { get } = useFetch();

  const [confirmAction, setConfirmAction] = useState(null);

  const mutations = {
    cancel: useCancelBooking(ADMIN_BOOKING_PATH),
    checkIn: useCheckInBooking(ADMIN_BOOKING_PATH),
    complete: useCompleteBooking(ADMIN_BOOKING_PATH),
  };
  const busy = Object.values(mutations).some((m) => m.isPending);

  const {
    data: booking,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["admin-booking-detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const resp = await get(`bookings/${id}`);
      if (!resp.status) {
        throw new Error(
          resp.message ||
            (typeof resp.error === "string"
              ? resp.error
              : "Gagal memuat detail booking"),
        );
      }
      return resp.data?.data ?? resp.data;
    },
  });

  // Lookup master addons jika relasi addon di booking_addons kosong (id: 0)
  const { data: masterAddonsRaw } = useQuery({
    queryKey: ["admin-addons-lookup"],
    enabled: Boolean(id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const resp = await get("addons?unpage=true");
      if (!resp.status) return [];
      return toArray(resp.data);
    },
  });

  const addonMap = useMemo(() => {
    const map = new Map();
    for (const a of Array.isArray(masterAddonsRaw) ? masterAddonsRaw : []) {
      map.set(Number(a.id), a);
    }
    return map;
  }, [masterAddonsRaw]);

  const runConfirmed = () => {
    if (!confirmAction || !booking) return;
    mutations[confirmAction].mutate(booking, {
      onSuccess: () => refetch(),
      onSettled: () => setConfirmAction(null),
    });
  };

  if (isLoading) {
    return (
      <div
        style={{
          display: "grid",
          placeItems: "center",
          minHeight: "40vh",
          gap: "0.75rem",
        }}
      >
        <Loader2 className="va-spin" size={28} />
        <p className="va-muted">Memuat detail booking…</p>
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div style={{ display: "grid", gap: "1rem" }}>
        <div>
          <Link to="/admin/bookings" className="va-btn va-btn--ghost va-btn--sm">
            <ArrowLeft size={15} /> Kembali ke daftar booking
          </Link>
        </div>
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error?.message || "Data booking tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const nights = countNights(
    String(booking.check_in_date || "").slice(0, 10),
    String(booking.check_out_date || "").slice(0, 10),
  );

  const resolvedAddons = Array.isArray(booking.booking_addons)
    ? booking.booking_addons.map((ba) => {
        const master = addonMap.get(Number(ba.addon_id));
        const hasEmbedded = ba.addon && Number(ba.addon.id) > 0 && ba.addon.title;
        const info = hasEmbedded ? ba.addon : master || ba.addon || {};
        return {
          ...ba,
          resolvedTitle: info.title || `Add-on #${ba.addon_id}`,
          resolvedSubtitle: info.subtitle || "",
          resolvedPrice: Number(info.price || 0),
        };
      })
    : [];

  const payments = Array.isArray(booking.payments) ? booking.payments : [];

  return (
    <div>
      {/* Navigasi Atas */}
      <div style={{ marginBottom: "1rem" }}>
        <Link to="/admin/bookings" className="va-btn va-btn--ghost va-btn--sm">
          <ArrowLeft size={15} /> Kembali ke Manajemen Booking
        </Link>
      </div>

      {/* Header Halaman */}
      <header className="va-adm-head">
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <h2 className="va-adm-title">Detail Booking #{booking.id}</h2>
            <StatusBadge status={booking.status} />
          </div>
          <p className="va-text" style={{ marginTop: "0.25rem" }}>
            Dibuat: {formatDateTime(booking.created_at)} · Terakhir diperbarui:{" "}
            {formatDateTime(booking.updated_at)}
          </p>
        </div>

        <div
          className="va-adm-actions"
          style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}
        >
          <button
            type="button"
            className="va-btn va-btn--ghost va-btn--sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw size={15} className={isFetching ? "va-spin" : ""} /> Muat
            ulang
          </button>

          {Object.entries(ACTIONS).map(([key, action]) => {
            if (!action.can(booking)) return null;
            if (booking?.check_in_at == null && key === "complete") return null;
            const Icon = action.icon;
            return (
              <button
                key={key}
                type="button"
                className={
                  key === "cancel" ? "va-btn va-btn--ghost va-btn--sm" : "va-btn va-btn--sm"
                }
                style={
                  key === "cancel"
                    ? { color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.35)" }
                    : {}
                }
                disabled={busy}
                onClick={() => setConfirmAction(key)}
              >
                <Icon size={15} /> {action.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Grid Utama 2 Kolom (Melebar ke kanan di layar lebar) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
          gap: "1.25rem",
          alignItems: "start",
        }}
      >
        {/* KOLOM KIRI */}
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* 1. Informasi Pemesan & Tamu */}
          <section
            style={{
              background: "var(--paper)",
              border: "1px solid var(--border, rgba(0,0,0,0.1))",
              padding: "1.25rem",
              display: "grid",
              gap: "0.6rem",
            }}
          >
            <h3
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "1rem",
                fontWeight: 700,
                borderBottom: "1px solid var(--line)",
                paddingBottom: "0.6rem",
                marginBottom: "0.2rem",
              }}
            >
              <User size={16} /> Informasi Pemesan &amp; Tamu
            </h3>
            <InfoRow
              label="Username / Nama"
              value={booking.user?.username || booking.user?.name || "-"}
              bold
            />
            <InfoRow
              label="User ID / Role"
              value={
                booking.user
                  ? `#${booking.user.id} (${booking.user.role})`
                  : "-"
              }
            />
            <InfoRow label="Email" value={booking.user?.email || "-"} />
            <InfoRow label="No. Telepon" value={booking.user?.phone || "-"} />
            <InfoRow
              label="Tamu Menginap (Guest)"
              value={`${booking.guest_count ?? 0} orang`}
            />
            <InfoRow
              label="Total Pengunjung (Visitor)"
              value={`${booking.visitor_count ?? 0} orang`}
            />
            <InfoRow
              label="Keperluan (Reason)"
              value={
                booking.reason
                  ? `${booking.reason.text}${booking.reason.is_other ? " (Lainnya)" : ""}`
                  : "-"
              }
            />
          </section>

          {/* 2. Jadwal Menginap & Kehadiran */}
          <section
            style={{
              background: "var(--paper)",
              border: "1px solid var(--border, rgba(0,0,0,0.1))",
              padding: "1.25rem",
              display: "grid",
              gap: "0.6rem",
            }}
          >
            <h3
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "1rem",
                fontWeight: 700,
                borderBottom: "1px solid var(--line)",
                paddingBottom: "0.6rem",
                marginBottom: "0.2rem",
              }}
            >
              <Calendar size={16} /> Jadwal &amp; Kehadiran
            </h3>
            <InfoRow
              label="Tanggal Check-in"
              value={formatDate(booking.check_in_date)}
            />
            <InfoRow
              label="Tanggal Check-out"
              value={formatDate(booking.check_out_date)}
            />
            <InfoRow
              label="Durasi Menginap"
              value={nights > 0 ? stayLabel(nights) : "-"}
            />
            <InfoRow
              label="Check-in Aktual"
              value={formatDateTime(booking.check_in_at)}
            />
            <InfoRow
              label="Check-out Aktual"
              value={formatDateTime(booking.check_out_at)}
            />
            <InfoRow
              label="Batas Pelunasan (Balance Due)"
              value={formatDateTime(booking.balance_due_at)}
            />
          </section>

          {/* 3. Daftar Booking Add-ons */}
          <section
            style={{
              background: "var(--paper)",
              border: "1px solid var(--border, rgba(0,0,0,0.1))",
              padding: "1.25rem",
              display: "grid",
              gap: "0.75rem",
            }}
          >
            <h3
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "1rem",
                fontWeight: 700,
                borderBottom: "1px solid var(--line)",
                paddingBottom: "0.6rem",
              }}
            >
              <Package size={16} /> Booking Add-ons ({resolvedAddons.length})
            </h3>

            {resolvedAddons.length === 0 ? (
              <p className="va-muted" style={{ fontSize: "0.88rem" }}>
                Tidak ada layanan add-on tambahan pada booking ini.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "0.55rem" }}>
                {resolvedAddons.map((ba) => (
                  <div
                    key={ba.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "0.65rem 0.85rem",
                      background: "var(--bg)",
                      border: "1px solid var(--line)",
                      fontSize: "0.88rem",
                    }}
                  >
                    <div>
                      <strong>{ba.resolvedTitle}</strong>
                      {ba.resolvedSubtitle && (
                        <span
                          className="va-muted"
                          style={{ marginLeft: "0.4rem" }}
                        >
                          · {ba.resolvedSubtitle}
                        </span>
                      )}
                      <div
                        className="va-muted"
                        style={{ fontSize: "0.76rem", marginTop: "0.15rem" }}
                      >
                        Addon ID #{ba.addon_id}
                        {ba.resolvedPrice > 0
                          ? ` · ${formatRupiah(ba.resolvedPrice)} / item`
                          : ""}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <strong>× {ba.quantity}</strong>
                      {ba.resolvedPrice > 0 && (
                        <div
                          className="va-muted"
                          style={{ fontSize: "0.78rem" }}
                        >
                          {formatRupiah(ba.resolvedPrice * ba.quantity)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* KOLOM KANAN */}
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* 4. Unit / Rental Option */}
          {booking.rental_option && (
            <section
              style={{
                background: "var(--paper)",
                border: "1px solid var(--border, rgba(0,0,0,0.1))",
                padding: "1.25rem",
                display: "grid",
                gap: "0.85rem",
              }}
            >
              <h3
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "1rem",
                  fontWeight: 700,
                  borderBottom: "1px solid var(--line)",
                  paddingBottom: "0.6rem",
                }}
              >
                <Home size={16} /> Unit Villa Dipesan
              </h3>

              <div
                style={{
                  display: "flex",
                  gap: "1rem",
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                {booking.rental_option.image && (
                  <img
                    src={booking.rental_option.image}
                    alt={booking.rental_option.title}
                    style={{
                      width: "120px",
                      height: "84px",
                      objectFit: "cover",
                      border: "1px solid var(--line)",
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <span
                    className="va-muted"
                    style={{ fontSize: "0.78rem", display: "block" }}
                  >
                    Unit #{booking.rental_option.id} ·{" "}
                    {booking.rental_option.subtitle}
                  </span>
                  <h4
                    style={{
                      fontSize: "1.1rem",
                      fontWeight: 700,
                      margin: "0.2rem 0",
                    }}
                  >
                    {booking.rental_option.title}
                  </h4>
                  <p className="va-muted" style={{ fontSize: "0.85rem" }}>
                    {booking.rental_option.description} ·{" "}
                    {booking.rental_option.room_count} kamar · Maks.{" "}
                    {booking.rental_option.max_capacity} orang
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 5. Rincian Biaya */}
          <section
            style={{
              background: "var(--paper)",
              border: "1px solid var(--border, rgba(0,0,0,0.1))",
              padding: "1.25rem",
              display: "grid",
              gap: "0.6rem",
            }}
          >
            <h3
              style={{
                fontSize: "1rem",
                fontWeight: 700,
                borderBottom: "1px solid var(--line)",
                paddingBottom: "0.6rem",
                marginBottom: "0.2rem",
              }}
            >
              Rincian Biaya
            </h3>
            <InfoRow
              label="Tipe Pembayaran"
              value={
                booking.payment_type === "deposit"
                  ? "Deposit (DP)"
                  : booking.payment_type === "full"
                    ? "Full Payment"
                    : humanize(booking.payment_type)
              }
            />
            <InfoRow
              label="Harga Sewa Villa (booking_price)"
              value={formatRupiah(booking.booking_price ?? 0)}
            />
            <InfoRow
              label="Diskon Voucher (discount_amount)"
              value={
                Number(booking.discount_amount) > 0
                  ? `- ${formatRupiah(booking.discount_amount)}`
                  : formatRupiah(0)
              }
            />
            <InfoRow
              label="Nominal Deposit (deposit_amount)"
              value={formatRupiah(booking.deposit_amount ?? 0)}
            />
            <div
              style={{
                borderTop: "1px solid var(--line)",
                paddingTop: "0.65rem",
                marginTop: "0.25rem",
              }}
            >
              <InfoRow
                label="Total Harga (total_price)"
                value={formatRupiah(booking.total_price ?? 0)}
                bold
              />
            </div>
          </section>

          {/* 6. Riwayat Pembayaran / Payments */}
          <section
            style={{
              background: "var(--paper)",
              border: "1px solid var(--border, rgba(0,0,0,0.1))",
              padding: "1.25rem",
              display: "grid",
              gap: "0.75rem",
            }}
          >
            <h3
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "1rem",
                fontWeight: 700,
                borderBottom: "1px solid var(--line)",
                paddingBottom: "0.6rem",
              }}
            >
              <CreditCard size={16} /> Riwayat Pembayaran ({payments.length})
            </h3>

            {payments.length === 0 ? (
              <p className="va-muted" style={{ fontSize: "0.88rem" }}>
                Belum ada transaksi pembayaran tercatat.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "0.75rem" }}>
                {payments.map((pay) => (
                  <div
                    key={pay.id}
                    style={{
                      padding: "0.9rem",
                      background: "var(--bg)",
                      border: "1px solid var(--line)",
                      display: "grid",
                      gap: "0.45rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.5rem",
                        flexWrap: "wrap",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                        }}
                      >
                        <strong style={{ textTransform: "uppercase" }}>
                          {pay.kind || "payment"}
                        </strong>
                        <span
                          className="va-muted"
                          style={{ fontFamily: "monospace", fontSize: "0.78rem" }}
                        >
                          #{pay.id}
                        </span>
                      </div>
                      <StatusBadge status={pay.status} />
                    </div>

                    <div
                      className="va-muted"
                      style={{
                        fontFamily: "monospace",
                        fontSize: "0.76rem",
                        wordBreak: "break-all",
                      }}
                    >
                      Order ID: {pay.order_id}
                    </div>

                    <InfoRow
                      label="Nominal"
                      value={formatRupiah(pay.amount ?? 0)}
                      bold
                    />
                    <InfoRow
                      label="Dibayar pada (paid_at)"
                      value={formatDateTime(pay.paid_at)}
                    />
                    <InfoRow
                      label="Kedaluwarsa (expires_at)"
                      value={formatDateTime(pay.expires_at)}
                    />
                    {pay.redirect_url && (
                      <div style={{ marginTop: "0.25rem" }}>
                        <a
                          href={pay.redirect_url}
                          target="_blank"
                          rel="noreferrer"
                          className="va-link"
                          style={{
                            fontSize: "0.84rem",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.35rem",
                          }}
                        >
                          Buka Halaman Midtrans <ExternalLink size={14} />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Dialog Konfirmasi Aksi */}
      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => !open && !busy && setConfirmAction(null)}
      >
        <DialogContent className="va-paper va-modal va-modal--sm">
          {confirmAction && (
            <>
              <DialogHeader className="va-modal__head">
                <DialogTitle className="va-modal__title">
                  {ACTIONS[confirmAction].title}
                </DialogTitle>
                <DialogDescription className="va-modal__desc">
                  {bookingFields(booking).code} ·{" "}
                  {bookingFields(booking).customerName}.{" "}
                  {ACTIONS[confirmAction].text}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="va-modal__foot">
                <button
                  type="button"
                  className="va-btn va-btn--ghost"
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                >
                  Kembali
                </button>
                <button
                  type="button"
                  className="va-btn"
                  disabled={busy}
                  onClick={runConfirmed}
                >
                  {busy ? <Loader2 size={16} className="va-spin" /> : null} Ya,{" "}
                  {ACTIONS[confirmAction].label}
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}