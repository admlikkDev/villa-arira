import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Loader2,
  AlertCircle,
  Ticket,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit3,
  CheckCircle2,
  XCircle,
  X,
} from "lucide-react";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah } from "../../../hooks/Usevillaquery";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import "../../../assets/styles/villa.css";

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const DOW = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const pad = (n) => String(n).padStart(2, "0");
const toISO = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const fmtDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const firstDow = (y, m) => {
  const d = new Date(y, m, 1).getDay();
  return d === 0 ? 6 : d - 1;
};

const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

const INITIAL_FORM = {
  code: "",
  discount_type: "percent",
  discount_value: "",
  max_discount: "",
  min_booking_amount: "",
  usage_limit: "",
  per_user_limit: "",
  startDate: "",
  endDate: "",
  startTime: "00:00",
  endTime: "23:59",
  is_active: true,
};

export default function VouchersIndex() {
  const { get, post, put, del } = useFetch();
  const queryClient = useQueryClient();

  const today = new Date();
  const todayISO = toISO(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const [page, setPage] = useState(1);
  const size = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [calMonth, setCalMonth] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [errors, setErrors] = useState({});

  const {
    data: respData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-vouchers", page, size],
    queryFn: async () => {
      const resp = await get(`vouchers?page=${page}&size=${size}&sort=asc`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : "Gagal memuat data voucher."
        );
      }
      return resp.data;
    },
    keepPreviousData: true,
  });

  const vouchers = Array.isArray(respData?.data) ? respData.data : [];
  const pagination = respData?.pagination || {
    page: 1,
    size: 10,
    total_items: vouchers.length,
    total_pages: 1,
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData(INITIAL_FORM);
    setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);

    let startDate = "";
    let startTime = "00:00";
    if (item.starts_at) {
      const d = new Date(item.starts_at);
      startDate = toISO(d.getFullYear(), d.getMonth(), d.getDate());
      startTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    let endDate = "";
    let endTime = "23:59";
    if (item.expires_at) {
      const d = new Date(item.expires_at);
      endDate = toISO(d.getFullYear(), d.getMonth(), d.getDate());
      endTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    setFormData({
      code: item.code || "",
      discount_type: item.discount_type || "percent",
      discount_value: item.discount_value ?? "",
      max_discount: item.max_discount ?? "",
      min_booking_amount: item.min_booking_amount ?? "",
      usage_limit: item.usage_limit ?? "",
      per_user_limit: item.per_user_limit ?? "",
      startDate,
      endDate,
      startTime,
      endTime,
      is_active: Boolean(item.is_active),
    });

    const refDate = startDate || endDate;
    if (refDate) {
      const [y, m] = refDate.split("-").map(Number);
      setCalMonth(new Date(y, m - 1, 1));
    } else {
      setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    }

    setErrors({});
    setModalOpen(true);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        type === "checkbox"
          ? checked
          : name === "code"
            ? value.toUpperCase()
            : value,
    }));
  };

  const pickDate = (iso) => {
    setFormData((prev) => {
      if ((!prev.startDate && !prev.endDate) || (prev.startDate && prev.endDate)) {
        return { ...prev, startDate: iso, endDate: "" };
      }
      if (!prev.startDate && prev.endDate) {
        if (iso <= prev.endDate) {
          return { ...prev, startDate: iso };
        }
        return { ...prev, startDate: prev.endDate, endDate: iso };
      }
      if (iso < prev.startDate) {
        return { ...prev, startDate: iso };
      }
      return { ...prev, endDate: iso };
    });
  };

  const clearDates = () => {
    setFormData((prev) => ({
      ...prev,
      startDate: "",
      endDate: "",
      startTime: "00:00",
      endTime: "23:59",
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: formData.code.trim(),
        discount_type: formData.discount_type,
        discount_value: Number(formData.discount_value),
        is_active: editingItem ? Boolean(formData.is_active) : true,
      };

      if (
        formData.discount_type === "percent" &&
        formData.max_discount !== "" &&
        formData.max_discount !== null
      ) {
        payload.max_discount = Number(formData.max_discount);
      }

      if (
        formData.min_booking_amount !== "" &&
        formData.min_booking_amount !== null
      ) {
        payload.min_booking_amount = Number(formData.min_booking_amount);
      }

      if (formData.usage_limit !== "" && formData.usage_limit !== null) {
        payload.usage_limit = Number(formData.usage_limit);
      }

      if (formData.per_user_limit !== "" && formData.per_user_limit !== null) {
        payload.per_user_limit = Number(formData.per_user_limit);
      }

      if (formData.startDate) {
        payload.starts_at = `${formData.startDate} ${formData.startTime || "00:00"}`;
      }

      if (formData.endDate) {
        payload.expires_at = `${formData.endDate} ${formData.endTime || "23:59"}`;
      } else if (formData.startDate && !editingItem) {
        payload.expires_at = `${formData.startDate} ${formData.endTime || "23:59"}`;
      }

      const resp = editingItem
        ? await put(`vouchers/${editingItem.id}`, payload)
        : await post("vouchers", payload);

      if (!resp.status) throw resp.error;
      return resp.data;
    },
    onSuccess: () => {
      toast.success(
        editingItem
          ? "Voucher berhasil diperbarui!"
          : "Voucher baru berhasil dibuat!"
      );
      queryClient.invalidateQueries({ queryKey: ["admin-vouchers"] });
      setModalOpen(false);
    },
    onError: (err) => {
      if (typeof err === "object" && err !== null) {
        setErrors(err);
      } else {
        setErrors({ general: String(err || "Gagal menyimpan voucher.") });
      }
      toast.error("Gagal menyimpan voucher.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await del(`vouchers/${id}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : "Gagal menghapus voucher."
        );
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Voucher berhasil dihapus.");
      queryClient.invalidateQueries({ queryKey: ["admin-vouchers"] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrors({});
    if (!formData.code.trim()) {
      setErrors({ code: "Kode voucher wajib diisi." });
      return;
    }
    if (!formData.discount_value || Number(formData.discount_value) <= 0) {
      setErrors({ discount_value: "Nilai diskon harus lebih dari 0." });
      return;
    }
    saveMutation.mutate();
  };

  // Render sel kalender
  const y = calMonth.getFullYear();
  const m = calMonth.getMonth();
  const calCells = [];
  for (let i = 0; i < firstDow(y, m); i += 1) {
    calCells.push(<span key={`e${i}`} />);
  }
  for (let d = 1; d <= daysIn(y, m); d += 1) {
    const iso = toISO(y, m, d);
    const isSel = iso === formData.startDate || iso === formData.endDate;
    const inRange =
      formData.startDate &&
      formData.endDate &&
      iso > formData.startDate &&
      iso < formData.endDate;

    calCells.push(
      <button
        key={iso}
        type="button"
        className="va-day"
        data-sel={isSel}
        data-range={Boolean(inRange)}
        data-today={iso === todayISO}
        disabled={iso < todayISO}
        onClick={() => pickDate(iso)}
      >
        {d}
      </button>
    );
  }

  const hasAnyDate = Boolean(formData.startDate || formData.endDate);

  if (isLoading) {
    return (
      <div className="va-state" style={{ minHeight: "60vh" }}>
        <Loader2 className="va-spin" size={32} />
        <p>Memuat daftar kode voucher...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="va-alert" role="alert" style={{ margin: "2rem" }}>
        <AlertCircle size={20} />
        <span>Gagal memuat data: {error?.message}</span>
      </div>
    );
  }

  return (
    <div>
      <header
        className="va-adm-head"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <h2 className="va-adm-title">Manajemen Kode Voucher</h2>
          <p className="va-text">
            Buat dan kelola kode promo diskon untuk reservasi villa.
          </p>
        </div>

        <button type="button" className="va-btn" onClick={openCreateModal}>
          <Plus size={18} /> Buat Voucher
        </button>
      </header>

      <div
        className="va-paper"
        style={{
          borderRadius: "12px",
          overflow: "hidden",
          border: "1px solid rgba(0,0,0,0.08)",
        }}
      >
        {vouchers.length === 0 ? (
          <div className="va-empty" style={{ padding: "3rem 1.5rem" }}>
            <Ticket size={32} style={{ opacity: 0.4, marginBottom: "0.5rem" }} />
            <strong>Belum ada kode voucher</strong>
            <p className="va-text">
              Klik tombol &ldquo;Buat Voucher&rdquo; untuk menambahkan kode promo
              pertama Anda.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.9rem",
                textAlign: "left",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "rgba(0,0,0,0.03)",
                    borderBottom: "1px solid rgba(0,0,0,0.08)",
                  }}
                >
                  <th style={{ padding: "0.9rem 1rem" }}>Kode</th>
                  <th style={{ padding: "0.9rem 1rem" }}>Diskon</th>
                  <th style={{ padding: "0.9rem 1rem" }}>Ketentuan</th>
                  <th style={{ padding: "0.9rem 1rem" }}>Kuota Pakai</th>
                  <th style={{ padding: "0.9rem 1rem" }}>Masa Berlaku</th>
                  <th style={{ padding: "0.9rem 1rem" }}>Status</th>
                  <th style={{ padding: "0.9rem 1rem", textAlign: "right" }}>
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => (
                  <tr
                    key={v.id}
                    style={{
                      borderBottom: "1px solid rgba(0,0,0,0.06)",
                    }}
                  >
                    <td style={{ padding: "0.9rem 1rem", fontWeight: 700 }}>
                      <span
                        style={{
                          background: "rgba(0,0,0,0.05)",
                          padding: "0.25rem 0.6rem",
                          borderRadius: "6px",
                          fontFamily: "monospace",
                          fontSize: "0.92rem",
                        }}
                      >
                        {v.code}
                      </span>
                    </td>
                    <td style={{ padding: "0.9rem 1rem" }}>
                      <strong>
                        {v.discount_type === "percent"
                          ? `${v.discount_value}%`
                          : formatRupiah(v.discount_value)}
                      </strong>
                      {v.discount_type === "percent" && v.max_discount ? (
                        <div className="va-muted" style={{ fontSize: "0.75rem" }}>
                          Maks. {formatRupiah(v.max_discount)}
                        </div>
                      ) : null}
                    </td>
                    <td style={{ padding: "0.9rem 1rem", fontSize: "0.82rem" }}>
                      <div>
                        Min. Booking:{" "}
                        <strong>
                          {v.min_booking_amount
                            ? formatRupiah(v.min_booking_amount)
                            : "Tidak ada"}
                        </strong>
                      </div>
                      <div className="va-muted">
                        Limit/User:{" "}
                        {v.per_user_limit ? `${v.per_user_limit}x` : "Unlimited"}
                      </div>
                    </td>
                    <td style={{ padding: "0.9rem 1rem", fontSize: "0.85rem" }}>
                      <strong>{v.used_count ?? 0}</strong> /{" "}
                      {v.usage_limit ? v.usage_limit : "∞"}
                    </td>
                    <td style={{ padding: "0.9rem 1rem", fontSize: "0.8rem" }}>
                      <div>
                        Mulai:{" "}
                        <strong>
                          {v.starts_at ? formatDateTime(v.starts_at) : "-"}
                        </strong>
                      </div>
                      <div className="va-muted">
                        Berakhir:{" "}
                        {v.expires_at
                          ? formatDateTime(v.expires_at)
                          : "Unlimited"}
                      </div>
                    </td>
                    <td style={{ padding: "0.9rem 1rem" }}>
                      {v.is_active ? (
                        <span
                          className="va-status"
                          data-status="paid"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.3rem",
                          }}
                        >
                          <CheckCircle2 size={13} /> Aktif
                        </span>
                      ) : (
                        <span
                          className="va-status"
                          data-status="rejected"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.3rem",
                            textDecoration: "none",
                          }}
                        >
                          <XCircle size={13} /> Nonaktif
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        padding: "0.9rem 1rem",
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        onClick={() => openEditModal(v)}
                        title="Edit Voucher"
                        style={{ marginRight: "0.35rem" }}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        onClick={() => setDeleteTarget(v)}
                        title="Hapus Voucher"
                        style={{ color: "#ef4444" }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0.9rem 1.25rem",
            borderTop: "1px solid rgba(0,0,0,0.06)",
            flexWrap: "wrap",
            gap: "0.75rem",
            fontSize: "0.85rem",
          }}
        >
          <span className="va-muted">
            Halaman <strong>{pagination.page}</strong> dari{" "}
            <strong>{pagination.total_pages || 1}</strong> (Total{" "}
            {pagination.total_items} voucher)
          </span>

          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} /> Sebelumnya
            </button>
            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              disabled={page >= (pagination.total_pages || 1)}
              onClick={() => setPage((p) => p + 1)}
            >
              Berikutnya <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Create / Edit Voucher */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "880px",
            width: "95vw",
            maxHeight: "90vh",
            display: "flex",
            flexDirection: "column",
            padding: 0,
            overflow: "hidden",
            zIndex: 9999,
          }}
        >
          <DialogHeader
            style={{
              padding: "1.25rem 1.5rem",
              borderBottom: "1px solid rgba(0,0,0,0.08)",
              flexShrink: 0,
            }}
          >
            <DialogTitle className="va-modal__title">
              {editingItem
                ? `Edit Voucher (${editingItem.code})`
                : "Buat Kode Voucher Baru"}
            </DialogTitle>
            <DialogDescription className="va-modal__desc">
              Pilih tanggal pada kalender untuk mengatur masa berlaku, atau
              biarkan kosong jika tanpa batas waktu (unlimited).
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              overflow: "hidden",
            }}
          >
            <div
              className="vp-modal__body"
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "1.5rem",
                alignItems: "start",
              }}
            >
              {/* Kolom Kiri: Kalender Picker */}
              <div className="vp-cal">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.75rem",
                  }}
                >
                  <span className="va-label" style={{ margin: 0 }}>
                    Masa Berlaku (Opsional)
                  </span>
                  {hasAnyDate && (
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      onClick={clearDates}
                      style={{
                        padding: "0.15rem 0.45rem",
                        fontSize: "0.75rem",
                        color: "#ef4444",
                      }}
                    >
                      <X size={12} /> Reset Tanggal
                    </button>
                  )}
                </div>

                <div
                  className="va-cal__bar"
                  style={{ marginBottom: "0.75rem" }}
                >
                  <button
                    type="button"
                    className="va-icon-btn"
                    onClick={() => setCalMonth(new Date(y, m - 1, 1))}
                    aria-label="Bulan sebelumnya"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <div className="va-cal__title" style={{ margin: 0 }}>
                    {MONTHS[m]} {y}
                  </div>
                  <button
                    type="button"
                    className="va-icon-btn"
                    onClick={() => setCalMonth(new Date(y, m + 1, 1))}
                    aria-label="Bulan berikutnya"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                <div className="va-cal__dow">
                  {DOW.map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
                <div className="va-cal__days">{calCells}</div>

                {/* Ringkasan starts_at & expires_at */}
                <div
                  style={{
                    marginTop: "0.85rem",
                    padding: "0.65rem 0.75rem",
                    borderRadius: "8px",
                    background: "rgba(0,0,0,0.03)",
                    fontSize: "0.8rem",
                    display: "grid",
                    gap: "0.25rem",
                  }}
                >
                  <div>
                    <span className="va-muted">Mulai (starts_at): </span>
                    <strong>
                      {formData.startDate
                        ? `${fmtDate(formData.startDate)}, ${formData.startTime}`
                        : "-"}
                    </strong>
                  </div>
                  <div>
                    <span className="va-muted">Berakhir (expires_at): </span>
                    <strong>
                      {formData.endDate
                        ? `${fmtDate(formData.endDate)}, ${formData.endTime}`
                        : formData.startDate
                          ? `${fmtDate(formData.startDate)}, ${formData.endTime}`
                          : "Unlimited"}
                    </strong>
                  </div>
                </div>

                {/* Input Jam Mulai & Berakhir */}
                <div
                  className="vp-row"
                  style={{ marginTop: "0.75rem", gap: "0.75rem" }}
                >
                  <div className="va-field">
                    <label className="va-label" htmlFor="v-start-time">
                      Jam Mulai
                    </label>
                    <input
                      id="v-start-time"
                      name="startTime"
                      type="time"
                      className="va-input"
                      value={formData.startTime}
                      onChange={handleChange}
                      disabled={!formData.startDate}
                    />
                  </div>
                  <div className="va-field">
                    <label className="va-label" htmlFor="v-end-time">
                      Jam Berakhir
                    </label>
                    <input
                      id="v-end-time"
                      name="endTime"
                      type="time"
                      className="va-input"
                      value={formData.endTime}
                      onChange={handleChange}
                      disabled={!hasAnyDate}
                    />
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Form Detail Voucher */}
              <div className="vp-fields">
                {errors.general && (
                  <div className="va-alert" role="alert">
                    <AlertCircle size={16} />
                    <span>{errors.general}</span>
                  </div>
                )}

                <div className="va-field">
                  <label className="va-label" htmlFor="v-code">
                    Kode Voucher *
                  </label>
                  <input
                    id="v-code"
                    name="code"
                    type="text"
                    className="va-input"
                    placeholder="cth. TESVOUCHER2"
                    value={formData.code}
                    onChange={handleChange}
                    disabled={saveMutation.isPending}
                  />
                  {errors.code && <p className="va-error">{errors.code}</p>}
                </div>

                <div className="vp-row">
                  <div className="va-field">
                    <label className="va-label" htmlFor="v-type">
                      Tipe Diskon *
                    </label>
                    <select
                      id="v-type"
                      name="discount_type"
                      className="va-input"
                      value={formData.discount_type}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    >
                      <option value="percent">Persentase (%)</option>
                      <option value="fixed">Nominal Tetap (Rp)</option>
                    </select>
                  </div>

                  <div className="va-field">
                    <label className="va-label" htmlFor="v-value">
                      {formData.discount_type === "percent"
                        ? "Diskon (%) *"
                        : "Nominal (Rp) *"}
                    </label>
                    <input
                      id="v-value"
                      name="discount_value"
                      type="number"
                      min="1"
                      max={
                        formData.discount_type === "percent" ? 100 : undefined
                      }
                      className="va-input"
                      placeholder={
                        formData.discount_type === "percent" ? "10" : "150000"
                      }
                      value={formData.discount_value}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    />
                    {errors.discount_value && (
                      <p className="va-error">{errors.discount_value}</p>
                    )}
                  </div>
                </div>

                {formData.discount_type === "percent" && (
                  <div className="va-field">
                    <label className="va-label" htmlFor="v-max">
                      Maksimal Diskon Harga (Rp)
                    </label>
                    <input
                      id="v-max"
                      name="max_discount"
                      type="number"
                      min="0"
                      className="va-input"
                      placeholder="cth. 150000 (opsional)"
                      value={formData.max_discount}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    />
                  </div>
                )}

                <div className="va-field">
                  <label className="va-label" htmlFor="v-min">
                    Minimal Harga Booking (Rp)
                  </label>
                  <input
                    id="v-min"
                    name="min_booking_amount"
                    type="number"
                    min="0"
                    className="va-input"
                    placeholder="cth. 1000000 (tidak termasuk addon)"
                    value={formData.min_booking_amount}
                    onChange={handleChange}
                    disabled={saveMutation.isPending}
                  />
                </div>

                <div className="vp-row">
                  <div className="va-field">
                    <label className="va-label" htmlFor="v-limit">
                      Total Kuota Pakai
                    </label>
                    <input
                      id="v-limit"
                      name="usage_limit"
                      type="number"
                      min="1"
                      className="va-input"
                      placeholder="Unlimited"
                      value={formData.usage_limit}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    />
                  </div>

                  <div className="va-field">
                    <label className="va-label" htmlFor="v-user-limit">
                      Limit Per User
                    </label>
                    <input
                      id="v-user-limit"
                      name="per_user_limit"
                      type="number"
                      min="1"
                      className="va-input"
                      placeholder="Unlimited"
                      value={formData.per_user_limit}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    />
                  </div>
                </div>

                {editingItem && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      cursor: "pointer",
                      fontSize: "0.9rem",
                      marginTop: "0.25rem",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="is_active"
                      checked={formData.is_active}
                      onChange={handleChange}
                      disabled={saveMutation.isPending}
                    />
                    <span>Voucher aktif dan dapat digunakan</span>
                  </label>
                )}
              </div>
            </div>

            <DialogFooter
              className="va-modal__foot"
              style={{
                padding: "1rem 1.5rem",
                borderTop: "1px solid rgba(0,0,0,0.06)",
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                className="va-btn va-btn--ghost"
                onClick={() => setModalOpen(false)}
                disabled={saveMutation.isPending}
              >
                Batal
              </button>
              <button
                type="submit"
                className="va-btn"
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending && (
                  <Loader2 size={16} className="va-spin" />
                )}
                {editingItem ? "Simpan Perubahan" : "Buat Voucher"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Konfirmasi Hapus */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="va-paper va-modal" style={{ maxWidth: "420px" }}>
          <DialogHeader>
            <DialogTitle>Hapus Kode Voucher?</DialogTitle>
            <DialogDescription>
              Anda yakin ingin menghapus voucher{" "}
              <strong>{deleteTarget?.code}</strong>? Tindakan ini tidak dapat
              dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter style={{ marginTop: "1rem" }}>
            <button
              type="button"
              className="va-btn va-btn--ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              Batal
            </button>
            <button
              type="button"
              className="va-btn"
              style={{ background: "#ef4444", color: "#fff" }}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2 size={16} className="va-spin" />
              )}
              Ya, Hapus
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}