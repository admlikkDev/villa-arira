import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  LogIn,
  Package,
  RefreshCw,
  User,
} from "lucide-react";
import { toast } from "sonner";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah } from "../../../hooks/Usevillaquery";
import "../../../assets/styles/villa.css";

const STATUS_BADGE = {
  pending: {
    label: "Pending",
    bg: "rgba(245, 158, 11, 0.12)",
    color: "#d97706",
  },
  paid: {
    label: "Paid",
    bg: "rgba(16, 185, 129, 0.12)",
    color: "#059669",
  },
  checked_in: {
    label: "Checked In",
    bg: "rgba(59, 130, 246, 0.12)",
    color: "#2563eb",
  },
  completed: {
    label: "Completed",
    bg: "rgba(107, 114, 128, 0.12)",
    color: "#4b5563",
  },
  cancelled: {
    label: "Cancelled",
    bg: "rgba(239, 68, 68, 0.12)",
    color: "#dc2626",
  },
  expired: {
    label: "Expired",
    bg: "rgba(239, 68, 68, 0.12)",
    color: "#dc2626",
  },
};

const fmtDateTime = (dt) => {
  if (!dt || String(dt).startsWith("0001-01-01")) return "-";
  return new Date(dt).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getEffectiveStatus = (item) => {
  const raw = String(item?.status || "pending").toLowerCase();
  if (raw === "cancelled" || raw === "completed" || raw === "expired") {
    return raw;
  }
  if (item?.check_out_at) return "completed";
  if (item?.check_in_at) return "checked_in";
  return raw;
};

function StatusTag({ status }) {
  const key = String(status || "pending").toLowerCase();
  const badge = STATUS_BADGE[key] || {
    label: key.toUpperCase(),
    bg: "rgba(107, 114, 128, 0.12)",
    color: "#4b5563",
  };
  return (
    <span
      style={{
        fontSize: "0.75rem",
        fontWeight: 700,
        padding: "0.2rem 0.65rem",
        background: badge.bg,
        color: badge.color,
      }}
    >
      {badge.label}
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

export default function EventBookingDetail() {
  const { id } = useParams();
  const { get, put } = useFetch();
  const queryClient = useQueryClient();

  const [confirmAction, setConfirmAction] = useState(null); // 'check-in' | 'complete'

  const {
    data: booking,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["admin-event-booking-detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const resp = await get(`event-bookings/${id}`);
      if (!resp.status) {
        throw new Error(
          resp.message ||
            (typeof resp.error === "string"
              ? resp.error
              : "Gagal memuat detail event booking"),
        );
      }
      return resp.data?.data ?? resp.data;
    },
  });

  const actionMutation = useMutation({
    mutationFn: async (action) => {
      const resp = await put(`event-bookings/${id}/${action}`, {});
      if (!resp.status) {
        throw new Error(
          resp.message ||
            (typeof resp.error === "string"
              ? resp.error
              : `Gagal memproses ${action}`),
        );
      }
      return resp.data;
    },
    onSuccess: (_, action) => {
      const msgMap = {
        "check-in": "Tamu event berhasil Check-In!",
        complete: "Event booking ditandai selesai!",
      };
      toast.success(msgMap[action] || "Status diperbarui!");
      queryClient.invalidateQueries({ queryKey: ["admin-event-bookings"] });
      queryClient.invalidateQueries({
        queryKey: ["admin-event-booking-detail", id],
      });
      setConfirmAction(null);
    },
    onError: (err) => {
      toast.error(err.message || "Terjadi kesalahan.");
      setConfirmAction(null);
    },
  });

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
        <p className="va-muted">Memuat detail event booking…</p>
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div style={{ display: "grid", gap: "1rem" }}>
        <div>
          <Link
            to="/admin/event-bookings"
            className="va-btn va-btn--ghost va-btn--sm"
          >
            <ArrowLeft size={15} /> Kembali ke daftar event booking
          </Link>
        </div>
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error?.message || "Data event booking tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const statusKey = getEffectiveStatus(booking);
  const pkg = booking.villa_package || {};
  const user = booking.user || {};
  const payment = booking.payment || null;
  const eventTitle = booking.title || pkg.title || "Paket Event";

  return (
    <div>
      {/* Navigasi Atas */}
      <div style={{ marginBottom: "1rem" }}>
        <Link
          to="/admin/event-bookings"
          className="va-btn va-btn--ghost va-btn--sm"
        >
          <ArrowLeft size={15} /> Kembali ke Manajemen Event Booking
        </Link>
      </div>

      {/* Header */}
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
            <h2 className="va-adm-title">
              Detail Event Booking #{booking.id}
            </h2>
            <StatusTag status={statusKey} />
          </div>
          <p className="va-text" style={{ marginTop: "0.25rem" }}>
            Dibuat: {fmtDateTime(booking.created_at)} · Terakhir diperbarui:{" "}
            {fmtDateTime(booking.updated_at)}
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

          {statusKey === "paid" && (
            <button
              type="button"
              className="va-btn va-btn--sm"
              disabled={actionMutation.isPending}
              onClick={() => setConfirmAction("check-in")}
            >
              <LogIn size={15} /> Check-In Event
            </button>
          )}

          {statusKey === "checked_in" && (
            <button
              type="button"
              className="va-btn va-btn--sm"
              disabled={actionMutation.isPending}
              onClick={() => setConfirmAction("complete")}
            >
              <CheckCircle2 size={15} /> Selesaikan Event
            </button>
          )}
        </div>
      </header>

      {/* Grid 2 Kolom */}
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
              value={user.username || user.name || "-"}
              bold
            />
            <InfoRow
              label="User ID / Role"
              value={user.id ? `#${user.id} (${user.role})` : "-"}
            />
            <InfoRow label="Email" value={user.email || "-"} />
            <InfoRow label="No. Telepon" value={user.phone || "-"} />
            <InfoRow
              label="Jumlah Tamu"
              value={`${booking.guest_count ?? 0} orang`}
              bold
            />
          </section>

          {/* 2. Jadwal Acara & Kehadiran */}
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
              <Calendar size={16} /> Jadwal &amp; Kehadiran Event
            </h3>
            <InfoRow
              label="Judul Acara"
              value={eventTitle}
              bold
            />
            <InfoRow
              label="Waktu Mulai (start_at)"
              value={fmtDateTime(booking.start_at)}
            />
            <InfoRow
              label="Waktu Selesai (end_at)"
              value={fmtDateTime(booking.end_at)}
            />
            <InfoRow
              label="Check-In Aktual"
              value={fmtDateTime(booking.check_in_at)}
            />
            <InfoRow
              label="Selesai Aktual (check_out_at)"
              value={fmtDateTime(booking.check_out_at)}
            />
          </section>
        </div>

        {/* KOLOM KANAN */}
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* 3. Paket Event (villa_package) */}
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
              <Package size={16} /> Paket &amp; Rincian Biaya
            </h3>
            <InfoRow
              label="Nama Paket"
              value={
                pkg.id ? `${pkg.title} (#${pkg.id})` : pkg.title || "-"
              }
              bold
            />
            <InfoRow label="Subjudul / Area" value={pkg.subtitle || "-"} />
            <InfoRow
              label="Tipe Tarif"
              value={
                pkg.type === "per_hour"
                  ? "Per Jam (per_hour)"
                  : pkg.type === "one_time"
                    ? "Sekali Acara (one_time)"
                    : pkg.type || "-"
              }
            />
            <InfoRow
              label="Kategori"
              value={pkg.is_wedding ? "Wedding" : "Event Reguler"}
            />
            <InfoRow
              label="Kapasitas Maksimal"
              value={pkg.max_capacity ? `${pkg.max_capacity} orang` : "-"}
            />
            <InfoRow
              label="Harga Satuan (price)"
              value={formatRupiah(booking.price ?? pkg.price ?? 0)}
            />
            <InfoRow
              label="Kuantitas / Durasi"
              value={
                pkg.type === "per_hour"
                  ? `${booking.quantity ?? 1} jam`
                  : `${booking.quantity ?? 1} paket`
              }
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

          {/* 4. Informasi Pembayaran (payment) */}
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
              <CreditCard size={16} /> Informasi Pembayaran
            </h3>

            {!payment ? (
              <p className="va-muted" style={{ fontSize: "0.88rem" }}>
                Data pembayaran belum tersedia.
              </p>
            ) : (
              <div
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
                      {payment.kind || "payment"}
                    </strong>
                    <span
                      className="va-muted"
                      style={{ fontFamily: "monospace", fontSize: "0.78rem" }}
                    >
                      #{payment.id}
                    </span>
                  </div>
                  <StatusTag status={payment.status} />
                </div>

                <div
                  className="va-muted"
                  style={{
                    fontFamily: "monospace",
                    fontSize: "0.76rem",
                    wordBreak: "break-all",
                  }}
                >
                  Order ID: {payment.order_id}
                </div>

                <InfoRow
                  label="Nominal Tagihan"
                  value={formatRupiah(payment.amount ?? 0)}
                  bold
                />
                <InfoRow
                  label="Dibayar pada (paid_at)"
                  value={fmtDateTime(payment.paid_at)}
                />
                <InfoRow
                  label="Kedaluwarsa (expires_at)"
                  value={fmtDateTime(payment.expires_at)}
                />
                <InfoRow
                  label="Dibuat pada"
                  value={fmtDateTime(payment.created_at)}
                />
                {payment.redirect_url && (
                  <div style={{ marginTop: "0.25rem" }}>
                    <a
                      href={payment.redirect_url}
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
            )}
          </section>
        </div>
      </div>

      {/* Modal Konfirmasi Aksi (Check-In / Complete) */}
      {confirmAction && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            display: "grid",
            placeItems: "center",
            zIndex: 50,
            padding: "1rem",
          }}
        >
          <div
            className="va-paper"
            style={{
              maxWidth: "420px",
              width: "100%",
              padding: "1.5rem",
              background: "var(--paper)",
              border: "1px solid var(--fg)",
            }}
          >
            <h3 className="va-h3" style={{ marginBottom: "0.5rem" }}>
              Konfirmasi{" "}
              {confirmAction === "check-in" ? "Check-In" : "Penyelesaian"}
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.5rem", fontSize: "0.9rem" }}
            >
              Apakah Anda yakin ingin memproses{" "}
              <strong>{confirmAction}</strong> untuk{" "}
              <strong>
                {eventTitle} (#{booking.id})
              </strong>
              ?
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
              }}
            >
              <button
                type="button"
                className="va-btn va-btn--ghost"
                disabled={actionMutation.isPending}
                onClick={() => setConfirmAction(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="va-btn"
                disabled={actionMutation.isPending}
                onClick={() => actionMutation.mutate(confirmAction)}
              >
                {actionMutation.isPending ? (
                  <Loader2 className="va-spin" size={16} />
                ) : (
                  "Ya, Lanjutkan"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}