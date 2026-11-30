import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Home,
  Loader2,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  User,
} from "lucide-react";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah } from "../../../hooks/Usevillaquery";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import "../../../assets/styles/villa.css";
import "../../../assets/styles/booking.css";

const STATUS_LABELS = {
  paid: "Sudah Dibayar",
  settlement: "Sudah Dibayar",
  pending: "Menunggu Pembayaran",
  expired: "Kedaluwarsa",
  failed: "Gagal",
  cancelled: "Dibatalkan",
  refunded: "Dikembalikan",
};

const KIND_LABELS = {
  full: "Full Payment",
  deposit: "Deposit (DP)",
  balance: "Pelunasan",
};

const formatDate = (iso) => {
  if (!iso || String(iso).startsWith("0001-01-01")) return "-";
  return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "id-ID",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );
};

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

const humanize = (s) =>
  String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

const BOX_STYLE = {
  padding: "1rem 1.15rem",
  borderRadius: 0,
  background: "rgba(0, 0, 0, 0.025)",
  border: "1px solid rgba(0, 0, 0, 0.09)",
};

function DetailSection({ icon: Icon, title, children }) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.45rem",
          marginBottom: "0.55rem",
        }}
      >
        {Icon && <Icon size={14} className="va-muted" />}
        <span
          className="va-label"
          style={{
            margin: 0,
            fontSize: "0.74rem",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}

function DetailGrid({ rows, columns = 2 }) {
  const validRows = rows.filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  );

  return (
    <dl
      style={{
        ...BOX_STYLE,
        display: "grid",
        gridTemplateColumns:
          columns === 2 ? "repeat(auto-fit, minmax(170px, 1fr))" : "1fr",
        gap: "0.8rem 1.25rem",
        margin: 0,
      }}
    >
      {validRows.map(([label, value]) => (
        <div
          key={label}
          style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}
        >
          <dt
            className="va-muted"
            style={{
              fontSize: "0.72rem",
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {label}
          </dt>
          <dd
            style={{
              margin: 0,
              fontWeight: 600,
              fontSize: "0.92rem",
              wordBreak: "break-word",
            }}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function PaymentsIndex() {
  const { get } = useFetch();

  // State paginasi (wajib)
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  // State filter opsional
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState("desc");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // State modal detail
  const [selectedPayment, setSelectedPayment] = useState(null);

  // Query daftar payments
  const {
    data: listResult,
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "admin-payments",
      { page, size, sort, search, status, kind, startDate, endDate },
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("size", String(size));

      if (sort) params.set("sort", sort);
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (kind) params.set("kind", kind);
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);

      const resp = await get(`payments?${params.toString()}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal memuat data pembayaran.",
        );
      }

      const body = resp.data ?? {};
      const items = Array.isArray(body.data) ? body.data : [];
      const pagination = body.pagination ?? {
        page,
        size,
        total_items: items.length,
        total_pages: 1,
      };

      return { items, pagination };
    },
    keepPreviousData: true,
  });

  // Query detail payment via GET payments/:id
  const { data: detailData, isFetching: fetchingDetail } = useQuery({
    queryKey: ["admin-payment-detail", selectedPayment?.id],
    enabled: Boolean(selectedPayment?.id),
    initialData: selectedPayment ?? undefined,
    queryFn: async () => {
      const resp = await get(`payments/${selectedPayment.id}`);
      if (!resp.status) return selectedPayment;
      return resp.data?.data ?? resp.data;
    },
  });

  const payments = listResult?.items ?? [];
  const pagination = listResult?.pagination ?? {
    page: 1,
    size: 10,
    total_items: 0,
    total_pages: 1,
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setKind("");
    setSort("desc");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const hasActiveFilter =
    Boolean(search) ||
    Boolean(status) ||
    Boolean(kind) ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sort !== "desc";

  const activeDetail = detailData || selectedPayment;
  const detailSource = activeDetail?.event_booking
    ? "event"
    : activeDetail?.booking
      ? "villa"
      : null;
  const detailCustomer =
    activeDetail?.booking?.user ?? activeDetail?.event_booking?.user ?? null;

  return (
    <div>
      {/* Header */}
      <header
        className="va-adm-head"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <h2 className="va-adm-title">Manajemen Pembayaran</h2>
          <p className="va-text">
            Pantau seluruh riwayat transaksi pembayaran sewa villa dan event
            booking.
          </p>
        </div>
        <div className="va-muted" style={{ fontSize: "0.85rem" }}>
          Total transaksi: <strong>{pagination.total_items}</strong>
        </div>
      </header>

      {/* Bar Filter & Pencarian */}
      <div
        className="va-paper"
        style={{
          padding: "1.15rem",
          marginBottom: "1.25rem",
          border: "1px solid rgba(0,0,0,0.09)",
          borderRadius: 0,
        }}
      >
        <form
          onSubmit={handleSearchSubmit}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: "0.75rem",
            alignItems: "end",
          }}
        >
          {/* Search Order ID */}
          <div style={{ gridColumn: "span 2" }}>
            <label
              className="va-label"
              htmlFor="pay-search"
              style={{ fontSize: "0.75rem" }}
            >
              Cari Order ID
            </label>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <input
                id="pay-search"
                type="text"
                className="va-input"
                placeholder="cth. BOOKING-2 atau EVENT-BOOKING-1"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                style={{ borderRadius: 0 }}
              />
              <button
                type="submit"
                className="va-btn va-btn--sm"
                style={{ borderRadius: 0, flexShrink: 0 }}
              >
                <Search size={15} /> Cari
              </button>
            </div>
          </div>

          {/* Status */}
          <div>
            <label
              className="va-label"
              htmlFor="pay-status"
              style={{ fontSize: "0.75rem" }}
            >
              Status
            </label>
            <select
              id="pay-status"
              className="va-input"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              style={{ borderRadius: 0 }}
            >
              <option value="">Semua Status</option>
              <option value="paid">Paid (Lunas)</option>
              <option value="pending">Pending</option>
              <option value="expired">Expired</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Kind */}
          <div>
            <label
              className="va-label"
              htmlFor="pay-kind"
              style={{ fontSize: "0.75rem" }}
            >
              Tipe Bayar (Kind)
            </label>
            <select
              id="pay-kind"
              className="va-input"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
              style={{ borderRadius: 0 }}
            >
              <option value="">Semua Tipe</option>
              <option value="full">Full Payment</option>
              <option value="deposit">Deposit</option>
              <option value="balance">Balance (Pelunasan)</option>
            </select>
          </div>

          {/* Start Date */}
          <div>
            <label
              className="va-label"
              htmlFor="pay-start"
              style={{ fontSize: "0.75rem" }}
            >
              Dari Tanggal
            </label>
            <input
              id="pay-start"
              type="date"
              className="va-input"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              style={{ borderRadius: 0 }}
            />
          </div>

          {/* End Date */}
          <div>
            <label
              className="va-label"
              htmlFor="pay-end"
              style={{ fontSize: "0.75rem" }}
            >
              Sampai Tanggal
            </label>
            <input
              id="pay-end"
              type="date"
              className="va-input"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              style={{ borderRadius: 0 }}
            />
          </div>

          {/* Sort */}
          <div>
            <label
              className="va-label"
              htmlFor="pay-sort"
              style={{ fontSize: "0.75rem" }}
            >
              Urutan
            </label>
            <select
              id="pay-sort"
              className="va-input"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              style={{ borderRadius: 0 }}
            >
              <option value="desc">Terbaru (DESC)</option>
              <option value="asc">Terlama (ASC)</option>
            </select>
          </div>

          {/* Reset */}
          {hasActiveFilter && (
            <div>
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--sm"
                onClick={handleResetFilters}
                style={{ width: "100%", borderRadius: 0 }}
              >
                <RotateCcw size={14} /> Reset Filter
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Konten Tabel */}
      {isLoading ? (
        <div className="va-state" style={{ minHeight: "40vh" }}>
          <Loader2 className="va-spin" size={28} />
          <p>Memuat data pembayaran…</p>
        </div>
      ) : isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error?.message || "Gagal memuat data pembayaran."}</span>
        </div>
      ) : payments.length === 0 ? (
        <div
          className="va-empty va-paper"
          style={{
            padding: "3rem 1.5rem",
            border: "1px solid rgba(0,0,0,0.09)",
            borderRadius: 0,
          }}
        >
          <strong>Tidak ada transaksi pembayaran ditemukan</strong>
          <p className="va-text">
            Coba ubah kata kunci pencarian atau filter tanggal/status Anda.
          </p>
        </div>
      ) : (
        <div
          className="va-paper"
          style={{
            border: "1px solid rgba(0,0,0,0.09)",
            borderRadius: 0,
            overflowX: "auto",
            opacity: isFetching ? 0.75 : 1,
            transition: "opacity 0.15s ease",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.88rem",
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid rgba(0,0,0,0.1)",
                  background: "rgba(0,0,0,0.025)",
                  fontSize: "0.75rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                <th style={{ padding: "0.85rem 1rem" }}>Order ID</th>
                <th style={{ padding: "0.85rem 1rem" }}>Pelanggan</th>
                <th style={{ padding: "0.85rem 1rem" }}>Jenis Pesanan</th>
                <th style={{ padding: "0.85rem 1rem" }}>Tipe</th>
                <th style={{ padding: "0.85rem 1rem" }}>Nominal</th>
                <th style={{ padding: "0.85rem 1rem" }}>Status</th>
                <th style={{ padding: "0.85rem 1rem" }}>Waktu Bayar</th>
                <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {payments.map((item) => {
                const isEvent = Boolean(item.event_booking);
                const customer =
                  item.booking?.user ?? item.event_booking?.user ?? null;
                const statusKey = String(item.status || "").toLowerCase();
                const kindKey = String(item.kind || "").toLowerCase();

                return (
                  <tr
                    key={item.id}
                    style={{ borderBottom: "1px solid rgba(0,0,0,0.07)" }}
                  >
                    <td style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>
                      <div>{item.order_id}</div>
                      <small className="va-muted" style={{ fontSize: "0.75rem" }}>
                        ID #{item.id}
                      </small>
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      {customer ? (
                        <>
                          <div style={{ fontWeight: 600 }}>
                            {customer.username}
                          </div>
                          <small
                            className="va-muted"
                            style={{ fontSize: "0.76rem" }}
                          >
                            {customer.email}
                          </small>
                        </>
                      ) : (
                        <span className="va-muted">-</span>
                      )}
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      {isEvent ? (
                        <div>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.3rem",
                              fontWeight: 600,
                            }}
                          >
                            <Sparkles size={13} /> Event #{item.event_booking.id}
                          </span>
                          <div
                            className="va-muted"
                            style={{ fontSize: "0.76rem" }}
                          >
                            {item.event_booking.villa_package?.title ||
                              item.event_booking.title ||
                              "-"}
                          </div>
                        </div>
                      ) : item.booking ? (
                        <div>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.3rem",
                              fontWeight: 600,
                            }}
                          >
                            <Home size={13} /> Villa Booking #{item.booking.id}
                          </span>
                          <div
                            className="va-muted"
                            style={{ fontSize: "0.76rem" }}
                          >
                            {formatDate(item.booking.check_in_date)} –{" "}
                            {formatDate(item.booking.check_out_date)}
                          </div>
                        </div>
                      ) : (
                        <span className="va-muted">-</span>
                      )}
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      {KIND_LABELS[kindKey] ?? humanize(kindKey)}
                    </td>

                    <td style={{ padding: "0.85rem 1rem", fontWeight: 700 }}>
                      {formatRupiah(item.amount ?? 0)}
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      <span
                        className="va-status"
                        data-status={statusKey}
                        style={{ borderRadius: 0 }}
                      >
                        {STATUS_LABELS[statusKey] ?? humanize(statusKey)}
                      </span>
                    </td>

                    <td style={{ padding: "0.85rem 1rem", fontSize: "0.82rem" }}>
                      <div>
                        {item.paid_at
                          ? formatDateTime(item.paid_at)
                          : "Belum dibayar"}
                      </div>
                      <small className="va-muted" style={{ fontSize: "0.74rem" }}>
                        Dibuat: {formatDateTime(item.created_at)}
                      </small>
                    </td>

                    <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        style={{ borderRadius: 0 }}
                        onClick={() => setSelectedPayment(item)}
                      >
                        <Eye size={14} /> Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Footer Paginasi */}
          <div
            style={{
              padding: "0.85rem 1rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.75rem",
              background: "rgba(0,0,0,0.015)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.82rem",
              }}
            >
              <span className="va-muted">Tampilkan</span>
              <select
                className="va-input"
                value={size}
                onChange={(e) => {
                  setSize(Number(e.target.value));
                  setPage(1);
                }}
                style={{
                  width: "auto",
                  padding: "0.3rem 0.6rem",
                  borderRadius: 0,
                  fontSize: "0.82rem",
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span className="va-muted">
                dari {pagination.total_items} data (Halaman {pagination.page}{" "}
                dari {Math.max(1, pagination.total_pages)})
              </span>
            </div>

            <div style={{ display: "flex", gap: "0.4rem" }}>
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--sm"
                style={{ borderRadius: 0 }}
                disabled={pagination.page <= 1 || isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} /> Sebelumnya
              </button>
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--sm"
                style={{ borderRadius: 0 }}
                disabled={
                  pagination.page >= pagination.total_pages || isFetching
                }
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Payment (GET payments/:id) */}
      <Dialog
        open={Boolean(selectedPayment)}
        onOpenChange={(open) => !open && setSelectedPayment(null)}
      >
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "880px",
            width: "95vw",
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            padding: 0,
            borderRadius: 0,
            overflow: "hidden",
            zIndex: 9999,
          }}
        >
          <DialogHeader
            style={{
              padding: "1.25rem 1.5rem",
              borderBottom: "1px solid rgba(0,0,0,0.09)",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
                flexWrap: "wrap",
                paddingRight: "1.5rem",
              }}
            >
              <DialogTitle style={{ margin: 0, fontSize: "1.15rem" }}>
                {activeDetail?.order_id || `Payment #${activeDetail?.id}`}
              </DialogTitle>
              {activeDetail?.status && (
                <span
                  className="va-status"
                  data-status={String(activeDetail.status).toLowerCase()}
                  style={{ borderRadius: 0 }}
                >
                  {STATUS_LABELS[String(activeDetail.status).toLowerCase()] ??
                    activeDetail.status}
                </span>
              )}
            </div>
            <DialogDescription style={{ marginTop: "0.25rem" }}>
              Detail transaksi pembayaran dan informasi pesanan terkait.
            </DialogDescription>
          </DialogHeader>

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "1.5rem",
            }}
          >
            {fetchingDetail && !activeDetail ? (
              <div className="va-state" style={{ minHeight: "12rem" }}>
                <Loader2 className="va-spin" size={26} />
                <p>Memuat detail pembayaran…</p>
              </div>
            ) : (
              activeDetail && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(340px, 1fr))",
                    gap: "1.35rem",
                    alignItems: "start",
                  }}
                >
                  {/* Kolom Kiri: Info Payment & Midtrans */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "1.25rem",
                    }}
                  >
                    <DetailSection
                      icon={CreditCard}
                      title="Informasi Transaksi"
                    >
                      <DetailGrid
                        rows={[
                          ["Payment ID", `#${activeDetail.id}`],
                          [
                            "Tipe Pembayaran",
                            KIND_LABELS[
                              String(activeDetail.kind || "").toLowerCase()
                            ] ?? humanize(activeDetail.kind),
                          ],
                          [
                            "Nominal",
                            formatRupiah(activeDetail.amount ?? 0),
                          ],
                          [
                            "Status",
                            STATUS_LABELS[
                              String(activeDetail.status || "").toLowerCase()
                            ] ?? humanize(activeDetail.status),
                          ],
                          [
                            "Waktu Dibayar",
                            formatDateTime(activeDetail.paid_at),
                          ],
                          [
                            "Batas Waktu (Expired)",
                            formatDateTime(activeDetail.expires_at),
                          ],
                          [
                            "Dibuat Pada",
                            formatDateTime(activeDetail.created_at),
                          ],
                          [
                            "Diperbarui Pada",
                            formatDateTime(activeDetail.updated_at),
                          ],
                        ]}
                      />
                    </DetailSection>

                    <DetailSection icon={Receipt} title="Referensi Midtrans">
                      <DetailGrid
                        columns={1}
                        rows={[
                          ["Order ID", activeDetail.order_id],
                          ["Snap Token", activeDetail.snap_token || "-"],
                          [
                            "Redirect URL",
                            activeDetail.redirect_url ? (
                              <a
                                href={activeDetail.redirect_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="va-link"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.35rem",
                                  fontSize: "0.84rem",
                                }}
                              >
                                Buka halaman pembayaran Midtrans{" "}
                                <ExternalLink size={13} />
                              </a>
                            ) : (
                              "-"
                            ),
                          ],
                        ]}
                      />
                    </DetailSection>
                  </div>

                  {/* Kolom Kanan: Info Pelanggan & Booking / Event Booking */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "1.25rem",
                    }}
                  >
                    <DetailSection icon={User} title="Informasi Pelanggan">
                      {detailCustomer ? (
                        <DetailGrid
                          rows={[
                            ["Username", detailCustomer.username],
                            ["User ID", `#${detailCustomer.id}`],
                            ["Email", detailCustomer.email || "-"],
                            ["No. Telepon", detailCustomer.phone || "-"],
                          ]}
                        />
                      ) : (
                        <div style={BOX_STYLE} className="va-muted">
                          Data pelanggan tidak tersedia.
                        </div>
                      )}
                    </DetailSection>

                    {detailSource === "villa" && activeDetail.booking && (
                      <DetailSection
                        icon={Home}
                        title="Detail Sewa Villa Terkait"
                      >
                        <DetailGrid
                          rows={[
                            ["Booking ID", `#${activeDetail.booking.id}`],
                            [
                              "Status Booking",
                              humanize(activeDetail.booking.status),
                            ],
                            [
                              "Tipe Villa",
                              activeDetail.booking.rental_option?.title || "-",
                            ],
                            [
                              "Check-in",
                              formatDate(activeDetail.booking.check_in_date),
                            ],
                            [
                              "Check-out",
                              formatDate(activeDetail.booking.check_out_date),
                            ],
                            [
                              "Tamu / Pengunjung",
                              `${activeDetail.booking.guest_count ?? 0} tamu · ${activeDetail.booking.visitor_count ?? 0} pengunjung`,
                            ],
                            [
                              "Harga Booking",
                              formatRupiah(
                                activeDetail.booking.booking_price ?? 0,
                              ),
                            ],
                            [
                              "Diskon",
                              formatRupiah(
                                activeDetail.booking.discount_amount ?? 0,
                              ),
                            ],
                            [
                              "Total Harga",
                              formatRupiah(
                                activeDetail.booking.total_price ?? 0,
                              ),
                            ],
                            [
                              "Keperluan",
                              activeDetail.booking.reason?.text || "-",
                            ],
                          ]}
                        />
                      </DetailSection>
                    )}

                    {detailSource === "event" &&
                      activeDetail.event_booking && (
                        <DetailSection
                          icon={Calendar}
                          title="Detail Event Booking Terkait"
                        >
                          <DetailGrid
                            rows={[
                              [
                                "Event Booking ID",
                                `#${activeDetail.event_booking.id}`,
                              ],
                              [
                                "Status Event",
                                humanize(activeDetail.event_booking.status),
                              ],
                              [
                                "Paket Event",
                                activeDetail.event_booking.villa_package
                                  ?.title || "-",
                              ],
                              [
                                "Judul Acara",
                                activeDetail.event_booking.title || "-",
                              ],
                              [
                                "Mulai Acara",
                                formatDateTime(
                                  activeDetail.event_booking.start_at,
                                ),
                              ],
                              [
                                "Selesai Acara",
                                formatDateTime(
                                  activeDetail.event_booking.end_at,
                                ),
                              ],
                              [
                                "Jumlah Tamu",
                                `${activeDetail.event_booking.guest_count ?? 0} orang`,
                              ],
                              [
                                "Total Harga",
                                formatRupiah(
                                  activeDetail.event_booking.total_price ?? 0,
                                ),
                              ],
                            ]}
                          />
                        </DetailSection>
                      )}

                    {!detailSource && (
                      <DetailSection icon={FileText} title="Pesanan Terkait">
                        <div style={BOX_STYLE} className="va-muted">
                          Tidak ada detail booking atau event booking terkait.
                        </div>
                      </DetailSection>
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          <DialogFooter
            style={{
              padding: "1rem 1.5rem",
              borderTop: "1px solid rgba(0,0,0,0.09)",
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost"
              style={{ borderRadius: 0 }}
              onClick={() => setSelectedPayment(null)}
            >
              Tutup
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}