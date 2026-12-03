import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  Package,
  RefreshCw,
  Sparkles,
  User,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah } from "../../../hooks/Usevillaquery";
import "../../../assets/styles/villa.css";

const REQUEST_STATUS = {
  pending: {
    label: "Menunggu Review",
    bg: "rgba(245, 158, 11, 0.12)",
    color: "#d97706",
  },
  approved: {
    label: "Disetujui",
    bg: "rgba(16, 185, 129, 0.12)",
    color: "#059669",
  },
  rejected: {
    label: "Ditolak",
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

const getErrorMsg = (resp, fallback) => {
  if (resp?.message) return resp.message;
  if (typeof resp?.error === "string") return resp.error;
  if (typeof resp?.error?.general === "string") return resp.error.general;
  return fallback;
};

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

export default function EventRequestDetail() {
  const { id } = useParams();
  const { get, put } = useFetch();
  const queryClient = useQueryClient();

  const [decisionModal, setDecisionModal] = useState(null); // 'approve' | 'reject'
  const [rejectReason, setRejectReason] = useState("");
  const [finalPrice, setFinalPrice] = useState("");

  const {
    data: request,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["admin-event-request-detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const resp = await get(`event-requests/${id}`);
      if (!resp.status) {
        throw new Error(
          getErrorMsg(resp, "Gagal memuat detail event request"),
        );
      }
      return resp.data?.data ?? resp.data;
    },
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ decision, payload }) => {
      const resp = await put(`event-requests/${id}/${decision}`, payload);
      if (!resp.status) {
        throw new Error(getErrorMsg(resp, `Gagal memproses ${decision}`));
      }
      return resp.data;
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.decision === "approve"
          ? "Permintaan event berhasil disetujui!"
          : "Permintaan event telah ditolak.",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-event-requests"] });
      queryClient.invalidateQueries({
        queryKey: ["admin-event-request-detail", id],
      });
      closeDecisionModal();
    },
    onError: (err) => {
      toast.error(err.message || "Gagal memproses permintaan.");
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
        <p className="va-muted">Memuat detail event request…</p>
      </div>
    );
  }

  if (isError || !request) {
    return (
      <div style={{ display: "grid", gap: "1rem" }}>
        <div>
          <Link
            to="/admin/request-event-bookings"
            className="va-btn va-btn--ghost va-btn--sm"
          >
            <ArrowLeft size={15} /> Kembali ke daftar event request
          </Link>
        </div>
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error?.message || "Data event request tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const statusKey = String(request.status || "pending").toLowerCase();
  const badge = REQUEST_STATUS[statusKey] || REQUEST_STATUS.pending;
  const user = request.user || {};
  const pkg = request.villa_package || null;
  const isCustom =
    (!request.villa_package_id && !pkg) || Boolean(pkg?.custom);

  const openDecisionModal = (decision) => {
    setDecisionModal(decision);
    setRejectReason("");
    setFinalPrice(isCustom ? (request.budget ?? "") : "");
  };

  const closeDecisionModal = () => {
    setDecisionModal(null);
    setRejectReason("");
    setFinalPrice("");
  };

  const handleConfirmDecision = (e) => {
    e.preventDefault();
    if (!decisionModal) return;

    let payload = {};
    if (decisionModal === "approve") {
      if (isCustom) {
        if (!finalPrice || Number(finalPrice) <= 0) {
          toast.error("Masukkan harga penawaran (price) untuk custom event.");
          return;
        }
        payload = { price: Number(finalPrice) };
      } else {
        payload = {};
      }
    } else if (decisionModal === "reject") {
      if (!rejectReason.trim()) {
        toast.error("Alasan penolakan (reject_reason) wajib diisi.");
        return;
      }
      payload = { reject_reason: rejectReason.trim() };
    }

    decisionMutation.mutate({ decision: decisionModal, payload });
  };

  return (
    <div>
      {/* Navigasi Atas */}
      <div style={{ marginBottom: "1rem" }}>
        <Link
          to="/admin/request-event-bookings"
          className="va-btn va-btn--ghost va-btn--sm"
        >
          <ArrowLeft size={15} /> Kembali ke Manajemen Event Request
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
              Detail Event Request #{request.id}
            </h2>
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
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                padding: "0.2rem 0.6rem",
                border: "1px solid var(--line)",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.3rem",
              }}
            >
              {isCustom ? (
                <>
                  <Sparkles size={12} /> Custom Event
                </>
              ) : (
                <>
                  <Package size={12} /> Paket Event
                </>
              )}
            </span>
          </div>

          <p className="va-text" style={{ marginTop: "0.25rem" }}>
            Diajukan: {fmtDateTime(request.created_at)} · Diperbarui:{" "}
            {fmtDateTime(request.updated_at)}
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

          {statusKey === "pending" && (
            <>
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--sm"
                style={{
                  color: "#ef4444",
                  borderColor: "rgba(239, 68, 68, 0.35)",
                }}
                onClick={() => openDecisionModal("reject")}
              >
                <X size={15} /> Tolak Pengajuan
              </button>
              <button
                type="button"
                className="va-btn va-btn--sm"
                onClick={() => openDecisionModal("approve")}
              >
                <Check size={15} /> Setujui Pengajuan
              </button>
            </>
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
          {/* 1. Detail Pengajuan Acara */}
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
              <FileText size={16} /> Informasi Pengajuan Acara
            </h3>

            <InfoRow
              label="Judul Acara (title)"
              value={request.title || "-"}
              bold
            />
            <InfoRow
              label="Jumlah Tamu (guest_count)"
              value={`${request.guest_count ?? 0} orang`}
              bold
            />
            <InfoRow
              label="Status Review"
              value={badge.label}
            />
            <InfoRow
              label="Direview pada (reviewed_at)"
              value={fmtDateTime(request.reviewed_at)}
            />
            <InfoRow
              label="ID Event Booking"
              value={
                request.event_booking_id ? (
                  <Link
                    to={`/admin/event-bookings/${request.event_booking_id}`}
                    className="va-link"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.3rem",
                      fontWeight: 700,
                    }}
                  >
                    Event Booking #{request.event_booking_id}{" "}
                    <ExternalLink size={13} />
                  </Link>
                ) : (
                  "Belum dibuat"
                )
              }
            />

            {request.budget !== undefined && request.budget !== null && (
              <InfoRow
                label="Budget Diajukan"
                value={formatRupiah(request.budget)}
              />
            )}
            {request.price !== undefined && request.price !== null && (
              <InfoRow
                label="Harga Disetujui"
                value={formatRupiah(request.price)}
                bold
              />
            )}

            <div>
              <span
                className="va-muted"
                style={{
                  fontSize: "0.85rem",
                  display: "block",
                  marginBottom: "0.4rem",
                }}
              >
                Deskripsi Kebutuhan (description)
              </span>
              <div
                style={{
                  padding: "0.85rem 1rem",
                  background: "var(--bg)",
                  borderLeft: "2px solid var(--fg)",
                  fontSize: "0.9rem",
                  whiteSpace: "pre-line",
                }}
              >
                {request.description || "-"}
              </div>
            </div>

            {request.reject_reason && (
              <div
                style={{
                  padding: "0.75rem 1rem",
                  background: "rgba(239, 68, 68, 0.08)",
                  borderLeft: "2px solid #dc2626",
                  fontSize: "0.88rem",
                  color: "#dc2626",
                }}
              >
                <strong>Alasan Penolakan:</strong> {request.reject_reason}
              </div>
            )}
          </section>

          {/* 2. Jadwal Acara */}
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
              <Calendar size={16} /> Jadwal Acara yang Diajukan
            </h3>
            <InfoRow
              label="Waktu Mulai (start_at)"
              value={fmtDateTime(request.start_at)}
              bold
            />
            <InfoRow
              label="Waktu Selesai (end_at)"
              value={fmtDateTime(request.end_at)}
              bold
            />
            <InfoRow
              label="Dibuat pada (created_at)"
              value={fmtDateTime(request.created_at)}
            />
            <InfoRow
              label="Diperbarui pada (updated_at)"
              value={fmtDateTime(request.updated_at)}
            />
          </section>
        </div>

        {/* KOLOM KANAN */}
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* 3. Informasi Pemohon (user) */}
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
              <User size={16} /> Informasi Pemohon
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
              label="Akun Terdaftar"
              value={fmtDateTime(user.created_at)}
            />
          </section>

          {/* 4. Detail Paket Villa (villa_package) */}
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
              <Package size={16} /> Paket Event Terkait
            </h3>

            {!pkg ? (
              <p className="va-muted" style={{ fontSize: "0.88rem" }}>
                Pengajuan ini merupakan <strong>Custom Event</strong> (tidak
                terikat paket standar).
              </p>
            ) : (
              <>
                <InfoRow
                  label="Nama Paket"
                  value={`${pkg.title} (#${pkg.id})`}
                  bold
                />
                <InfoRow label="Subjudul / Area" value={pkg.subtitle || "-"} />
                <InfoRow
                  label="Tipe Tarif (type)"
                  value={
                    pkg.type === "one_time"
                      ? "Sekali Acara (one_time)"
                      : pkg.type === "per_hour"
                        ? "Per Jam (per_hour)"
                        : pkg.type || "-"
                  }
                />
                <InfoRow
                  label="Kategori Paket"
                  value={pkg.is_wedding ? "Wedding Package" : "Event Reguler"}
                />
                <InfoRow
                  label="Custom Package"
                  value={pkg.custom ? "Ya" : "Tidak"}
                />
                <InfoRow
                  label="Wajib Approval Admin"
                  value={pkg.requires_approval ? "Ya" : "Tidak"}
                />
                <InfoRow
                  label="Kapasitas Maksimal"
                  value={
                    pkg.max_capacity ? `${pkg.max_capacity} orang` : "-"
                  }
                />
                <InfoRow label="Urutan Tampil" value={pkg.sort_order ?? "-"} />
                <div
                  style={{
                    borderTop: "1px solid var(--line)",
                    paddingTop: "0.6rem",
                    marginTop: "0.2rem",
                  }}
                >
                  <InfoRow
                    label="Tarif Dasar Paket (price)"
                    value={formatRupiah(pkg.price ?? 0)}
                    bold
                  />
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Modal Approve / Reject */}
      {decisionModal && (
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
              maxWidth: "460px",
              width: "100%",
              padding: "1.5rem",
              background: "var(--paper)",
              border: "1px solid var(--fg)",
            }}
          >
            <h3 className="va-h3" style={{ marginBottom: "0.4rem" }}>
              {decisionModal === "approve"
                ? "Setujui Pengajuan Event"
                : "Tolak Pengajuan Event"}
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.25rem", fontSize: "0.9rem" }}
            >
              Acara: <strong>{request.title}</strong>
            </p>

            <form
              onSubmit={handleConfirmDecision}
              style={{ display: "grid", gap: "1rem" }}
            >
              {decisionModal === "approve" && isCustom && (
                <div className="va-field">
                  <label className="va-label" htmlFor="er-detail-final-price">
                    <Wallet
                      size={13}
                      style={{ display: "inline", marginRight: "0.3rem" }}
                    />
                    Harga Penawaran Custom Event (Rp) *
                  </label>
                  <input
                    id="er-detail-final-price"
                    type="number"
                    min="1"
                    required
                    className="va-input"
                    placeholder="cth. 1000000"
                    value={finalPrice}
                    onChange={(e) => setFinalPrice(e.target.value)}
                  />
                </div>
              )}

              {decisionModal === "approve" && !isCustom && (
                <p
                  className="va-text"
                  style={{
                    fontSize: "0.88rem",
                    padding: "0.75rem",
                    background: "var(--bg)",
                    border: "1px solid var(--line)",
                  }}
                >
                  Pengajuan ini menggunakan paket{" "}
                  <strong>{pkg?.title}</strong> dengan tarif standar paket. Klik
                  konfirmasi untuk menyetujui.
                </p>
              )}

              {decisionModal === "reject" && (
                <div className="va-field">
                  <label
                    className="va-label"
                    htmlFor="er-detail-reject-reason"
                  >
                    Alasan Penolakan *
                  </label>
                  <textarea
                    id="er-detail-reject-reason"
                    rows={3}
                    required
                    className="va-input"
                    placeholder="Masukkan alasan penolakan untuk pemohon..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "0.5rem",
                  marginTop: "0.5rem",
                }}
              >
                <button
                  type="button"
                  className="va-btn va-btn--ghost"
                  disabled={decisionMutation.isPending}
                  onClick={closeDecisionModal}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="va-btn"
                  style={
                    decisionModal === "reject"
                      ? { background: "#ef4444", color: "#fff" }
                      : {}
                  }
                  disabled={decisionMutation.isPending}
                >
                  {decisionMutation.isPending ? (
                    <Loader2 className="va-spin" size={16} />
                  ) : decisionModal === "approve" ? (
                    "Konfirmasi Setujui"
                  ) : (
                    "Konfirmasi Tolak"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}