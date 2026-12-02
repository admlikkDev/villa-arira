import { useMemo, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CreditCard,
  ExternalLink,
  FileText,
  Home,
  Loader2,
  Receipt,
  Share2,
  Tag,
  Users,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { formatRupiah } from "../hooks/Usevillaquery";
import useFetch from "../hooks/useFetch";
import {
  BOOKINGS_KEY,
  STATUS_LABEL,
  bookingFields,
  canCancel,
  errorText,
  useCancelBooking,
} from "../hooks/useBooking";
import { loadSnap } from "../hooks/useSnap";
import SectionState from "../components/SectionState";
import { findLinkedRequest } from "./MyBookingPage";
import "../assets/styles/villa.css";
import "../assets/styles/booking.css";

const EVENT_BOOKINGS_KEY = "my-event-bookings";
const EVENT_REQUESTS_KEY = "my-event-requests";

const formatDate = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString(
        "id-ID",
        {
          day: "numeric",
          month: "short",
          year: "numeric",
        },
      )
    : "-";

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

const humanize = (s) =>
  String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

const LABEL = {
  ...STATUS_LABEL,
  pending: "Menunggu pembayaran",
  approved: "Disetujui",
  rejected: "Ditolak",
  paid: "Sudah dibayar",
  settlement: "Sudah dibayar",
  partially_paid: "Dibayar sebagian",
  awaiting_balance: "Menunggu pelunasan",
  checked_in: "Sedang berlangsung",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
};

const PAID_STATUSES = [
  "paid",
  "settlement",
  "capture",
  "completed",
  "checked_in",
];

const snapTokenFrom = (body) => {
  const d = body?.data ?? body;
  return (
    d?.snap_token ??
    d?.payment?.snap_token ??
    d?.payments?.find((p) => p.status === "pending")?.snap_token ??
    d?.payments?.[0]?.snap_token ??
    null
  );
};

const redirectUrlFrom = (body) => {
  const d = body?.data ?? body;
  return (
    d?.redirect_url ??
    d?.payment?.redirect_url ??
    d?.payments?.find((p) => p.status === "pending")?.redirect_url ??
    d?.payments?.[0]?.redirect_url ??
    null
  );
};

async function payWithSnap(token, onChange) {
  const snap = await loadSnap();
  snap.pay(token, {
    onSuccess: () => {
      toast.success("Pembayaran berhasil!");
      onChange();
    },
    onPending: () => {
      toast.info("Menunggu pembayaran selesai.");
      onChange();
    },
    onError: () => toast.error("Pembayaran gagal."),
    onClose: () => toast.warning("Pembayaran belum selesai."),
  });
}

const CARD_BOX_STYLE = {
  padding: "1.25rem 1.4rem",
  borderRadius: 0,
  background: "rgba(255, 255, 255, 0.55)",
  border: "1px solid rgba(43, 30, 22, 0.14)",
};

function SectionHeader({ icon: Icon, title }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
        marginBottom: "0.65rem",
      }}
    >
      {Icon && <Icon size={15} style={{ opacity: 0.7 }} />}
      <span
        className="va-label"
        style={{
          margin: 0,
          fontSize: "0.75rem",
          fontWeight: 600,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {title}
      </span>
    </div>
  );
}

function InfoGrid({ rows, columns = 2 }) {
  const validRows = rows.filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  );

  return (
    <dl
      style={{
        ...CARD_BOX_STYLE,
        display: "grid",
        gridTemplateColumns:
          columns === 2 ? "repeat(auto-fit, minmax(180px, 1fr))" : "1fr",
        gap: "1rem 1.5rem",
        margin: 0,
      }}
    >
      {validRows.map(([label, value]) => (
        <div
          key={label}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
          }}
        >
          <dt
            className="va-muted"
            style={{
              fontSize: "0.72rem",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {label}
          </dt>
          <dd style={{ margin: 0, fontWeight: 600, fontSize: "0.96rem" }}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function BookingDetailPage() {
  const { type, id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const { get, post, put } = useFetch();
  const queryClient = useQueryClient();

  const [copied, setCopied] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const initialItem = location.state?.item ?? null;
  const enabled = Boolean(user) && Boolean(id);

  /* ---------- 1. Fetch Detail Villa ---------- */
  const {
    data: villaRaw,
    isLoading: loadingVilla,
    isError: errorVilla,
    error: errVilla,
    refetch: refetchVilla,
  } = useQuery({
    queryKey: ["booking-detail", id],
    enabled: enabled && type === "villa",
    initialData: type === "villa" ? initialItem : undefined,
    queryFn: async () => {
      const resp = await get(`bookings/${id}`);
      if (!resp.status)
        throw new Error(errorText(resp.error) || "Pesanan tidak ditemukan.");
      return resp.data?.data ?? resp.data;
    },
  });

  /* ---------- 2. Fetch Detail Event Booking (event-bookings/:id) ---------- */
  const {
    data: eventBookingFetched,
    isLoading: loadingEventDetail,
    isError: errorEventDetail,
    error: errEventDetail,
    refetch: refetchEventDetail,
  } = useQuery({
    queryKey: ["event-booking-detail", id],
    enabled: enabled && type === "event-booking",
    initialData: type === "event-booking" ? initialItem : undefined,
    queryFn: async () => {
      const resp = await get(`event-bookings/${id}`);
      if (!resp.status)
        throw new Error(
          errorText(resp.error) || "Detail event booking tidak ditemukan.",
        );
      return resp.data?.data ?? resp.data;
    },
  });

  /* ---------- 3. Fetch Daftar Event Bookings & Requests (untuk relasi) ---------- */
  const { data: eventBookings = [], refetch: refetchEventBookings } = useQuery({
    queryKey: [EVENT_BOOKINGS_KEY],
    enabled: enabled && (type === "event-booking" || type === "event-request"),
    queryFn: async () => {
      const resp = await get("my-event-bookings?unpage=true&sort=desc");
      if (!resp.status) return [];
      const raw = resp.data?.data ?? resp.data;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const {
    data: eventRequests = [],
    isLoading: loadingRequestList,
    refetch: refetchEventRequests,
  } = useQuery({
    queryKey: [EVENT_REQUESTS_KEY],
    enabled: enabled && (type === "event-booking" || type === "event-request"),
    queryFn: async () => {
      const resp = await get("my-event-requests?unpage=true&sort=desc");
      if (!resp.status) return [];
      const raw = resp.data?.data ?? resp.data;
      return Array.isArray(raw) ? raw : [];
    },
  });

  /* ---------- 4. Fetch Detail Event Request ---------- */
  const {
    data: requestFetched,
    isLoading: loadingRequestDetail,
    refetch: refetchRequestDetail,
  } = useQuery({
    queryKey: ["event-request-detail", id],
    enabled: enabled && type === "event-request",
    initialData: type === "event-request" ? initialItem : undefined,
    queryFn: async () => {
      const resp = await get(`event-requests/${id}`);
      if (!resp.status) {
        const fromList = eventRequests.find((r) => String(r.id) === String(id));
        if (fromList) return fromList;
        throw new Error(
          errorText(resp.error) || "Pengajuan event tidak ditemukan.",
        );
      }
      return resp.data?.data ?? resp.data;
    },
  });

  /* ---------- Mutasi Batal ---------- */
  const cancelVilla = useCancelBooking();

  const cancelEventMutation = useMutation({
    mutationFn: async (path) => {
      const resp = await put(path, {});
      if (!resp.status) throw new Error(errorText(resp.error));
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Pesanan berhasil dibatalkan.");
      setConfirmingCancel(false);
      queryClient.invalidateQueries({ queryKey: [EVENT_BOOKINGS_KEY] });
      queryClient.invalidateQueries({ queryKey: [EVENT_REQUESTS_KEY] });
      refetchEventDetail();
      refetchEventBookings();
      refetchEventRequests();
      refetchRequestDetail();
    },
    onError: (err) => toast.error(err.message),
  });

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const validTypes = ["villa", "event-booking", "event-request"];
  if (!validTypes.includes(type)) {
    return (
      <SectionState
        tone="paper"
        full
        label="Halaman tidak ditemukan"
        error="Jenis pesanan tidak valid."
      />
    );
  }

  /* ---------- Resolusi Data ---------- */
  const eventBookingItem = useMemo(() => {
    if (type !== "event-booking") return null;
    return (
      eventBookingFetched ??
      eventBookings.find((eb) => String(eb.id) === String(id)) ??
      initialItem
    );
  }, [type, eventBookingFetched, eventBookings, id, initialItem]);

  const linkedRequestForBooking = useMemo(() => {
    if (!eventBookingItem) return null;
    return (
      location.state?.linkedRequest ??
      findLinkedRequest(eventBookingItem, eventRequests)
    );
  }, [eventBookingItem, eventRequests, location.state]);

  const eventRequestItem = useMemo(() => {
    if (type !== "event-request") return null;
    return (
      requestFetched ??
      eventRequests.find((er) => String(er.id) === String(id)) ??
      initialItem
    );
  }, [type, requestFetched, eventRequests, id, initialItem]);

  const linkedBookingForRequest = useMemo(() => {
    if (!eventRequestItem) return null;
    if (location.state?.linkedBooking) return location.state.linkedBooking;
    return (
      eventBookings.find((eb) => {
        const req = findLinkedRequest(eb, [eventRequestItem]);
        return req && String(req.id) === String(eventRequestItem.id);
      }) ?? null
    );
  }, [eventRequestItem, eventBookings, location.state]);

  const isLoading =
    (type === "villa" && loadingVilla && !villaRaw) ||
    (type === "event-booking" && loadingEventDetail && !eventBookingItem) ||
    (type === "event-request" &&
      loadingRequestDetail &&
      loadingRequestList &&
      !eventRequestItem);

  if (isLoading) {
    return <SectionState tone="paper" full label="Memuat detail pesanan…" />;
  }

  const activeItem =
    type === "villa"
      ? villaRaw
      : type === "event-booking"
        ? eventBookingItem
        : eventRequestItem;

  const hasLoadError =
    (type === "villa" && errorVilla && !villaRaw) ||
    (type === "event-booking" && errorEventDetail && !eventBookingItem);

  if (hasLoadError || !activeItem) {
    return (
      <main className="va-paper">
        <section className="va-section">
          <div
            className="va-wrap"
            style={{ textAlign: "center", padding: "5rem 1rem" }}
          >
            <h1 className="va-h2">Detail pesanan tidak ditemukan</h1>
            <p className="va-text" style={{ marginTop: "0.5rem" }}>
              {errVilla?.message ||
                errEventDetail?.message ||
                "Data pesanan tidak tersedia atau Anda tidak memiliki akses ke pesanan ini."}
            </p>
            <Link
              to="/riwayat-pesanan"
              className="va-btn"
              style={{ marginTop: "1.25rem", borderRadius: 0 }}
            >
              <ArrowLeft size={16} /> Kembali ke Riwayat Pesanan
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const handleCopyLink = async () => {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link detail pesanan berhasil disalin!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Gagal menyalin link.");
    }
  };

  /* ---------- Kalkulasi Field Villa ---------- */
  const vf = type === "villa" ? bookingFields(villaRaw) : null;
  const visitorCount = villaRaw?.visitor_count ?? null;
  const paymentType = villaRaw?.payment_type
    ? String(villaRaw.payment_type).toLowerCase() === "deposit"
      ? "Deposit (DP 10%)"
      : "Full Payment (Lunas)"
    : null;
  const voucherCode =
    villaRaw?.voucher_code ?? villaRaw?.voucher?.code ?? null;
  const discountAmount = Number(
    villaRaw?.discount_amount ?? villaRaw?.voucher_discount ?? 0,
  );
  const baseRentPrice = Number(
    villaRaw?.base_price ?? villaRaw?.rental_price ?? villaRaw?.subtotal ?? 0,
  );
  const paymentsList = Array.isArray(villaRaw?.payments)
    ? villaRaw.payments
    : [];
  const totalPaid = paymentsList
    .filter((p) =>
      ["paid", "settlement", "capture"].includes(
        String(p.status ?? "").toLowerCase(),
      ),
    )
    .reduce((sum, p) => sum + Number(p.amount ?? p.gross_amount ?? 0), 0);
  const remainingBalance =
    vf?.total && totalPaid > 0 && totalPaid < Number(vf.total)
      ? Number(vf.total) - totalPaid
      : 0;

  /* ---------- Status Lunas Event Request ---------- */
  const reqStatusRaw = String(
    eventRequestItem?.status || "pending",
  ).toLowerCase();
  const linkedBookingStatus = String(
    linkedBookingForRequest?.status || "",
  ).toLowerCase();
  const reqPayStatus = String(
    eventRequestItem?.payment_status || eventRequestItem?.payment?.status || "",
  ).toLowerCase();
  const hasPaidReqPayment = Array.isArray(eventRequestItem?.payments)
    ? eventRequestItem.payments.some((p) =>
        PAID_STATUSES.includes(String(p.status || "").toLowerCase()),
      )
    : false;
  const hasPaidLinkedReqPayment = Array.isArray(
    linkedBookingForRequest?.payments,
  )
    ? linkedBookingForRequest.payments.some((p) =>
        PAID_STATUSES.includes(String(p.status || "").toLowerCase()),
      )
    : false;

  const isRequestPaid =
    PAID_STATUSES.includes(reqStatusRaw) ||
    PAID_STATUSES.includes(linkedBookingStatus) ||
    PAID_STATUSES.includes(reqPayStatus) ||
    hasPaidReqPayment ||
    hasPaidLinkedReqPayment;

  const pageTitle =
    type === "villa"
      ? vf.code
      : type === "event-booking"
        ? eventBookingItem.payment?.order_id ||
          eventBookingItem.booking_code ||
          `EVENT-BOOKING-${eventBookingItem.id}`
        : eventRequestItem.title || `REQ-#${eventRequestItem.id}`;

  const activeStatus =
    type === "villa"
      ? vf.status
      : type === "event-booking"
        ? String(eventBookingItem.status || "pending").toLowerCase()
        : isRequestPaid
          ? "paid"
          : reqStatusRaw;

  const createdAt =
    type === "villa"
      ? vf.createdAt
      : type === "event-booking"
        ? eventBookingItem.created_at
        : eventRequestItem.created_at;

  /* ---------- Handler Pembayaran ---------- */
  const handlePayVilla = async () => {
    try {
      setPaying(true);
      let token = null;
      if (vf.status === "pending") {
        const resp = await get(`bookings/${villaRaw.id}`);
        token = resp.status ? snapTokenFrom(resp.data) : null;
        token = token || vf.snapToken;
      } else {
        const resp = await post(`my-bookings/${villaRaw.id}/balance`);
        if (!resp.status)
          throw new Error(
            errorText(resp.error) || "Gagal memproses pelunasan.",
          );
        token = snapTokenFrom(resp.data);
      }
      if (!token) throw new Error("Token pembayaran tidak ditemukan.");
      await payWithSnap(token, () => {
        queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY });
        refetchVilla();
      });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const handlePayEventBooking = async () => {
    try {
      setPaying(true);
      const resp = await get(`event-bookings/${eventBookingItem.id}`);
      if (!resp.status)
        throw new Error(
          errorText(resp.error) || "Gagal memuat data pembayaran event.",
        );

      const token =
        snapTokenFrom(resp.data) || snapTokenFrom(eventBookingItem);
      const redirectUrl =
        redirectUrlFrom(resp.data) || redirectUrlFrom(eventBookingItem);

      if (!token) {
        if (redirectUrl) {
          window.location.href = redirectUrl;
          return;
        }
        throw new Error("Token atau URL pembayaran tidak ditemukan.");
      }

      await payWithSnap(token, () => {
        queryClient.invalidateQueries({ queryKey: [EVENT_BOOKINGS_KEY] });
        refetchEventDetail();
        refetchEventBookings();
      });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const handlePayEventRequest = async () => {
    try {
      setPaying(true);
      const resp = await put(`my-event-requests/${eventRequestItem.id}/pay`, {});
      if (!resp.status)
        throw new Error(
          errorText(resp.error) || "Gagal memproses pembayaran pengajuan event.",
        );
      const token = snapTokenFrom(resp.data);
      const redirectUrl = redirectUrlFrom(resp.data);
      if (!token) {
        if (redirectUrl) {
          window.location.href = redirectUrl;
          return;
        }
        throw new Error("Token pembayaran tidak ditemukan.");
      }
      await payWithSnap(token, () => {
        queryClient.invalidateQueries({ queryKey: [EVENT_REQUESTS_KEY] });
        queryClient.invalidateQueries({ queryKey: [EVENT_BOOKINGS_KEY] });
        refetchRequestDetail();
        refetchEventRequests();
        refetchEventBookings();
      });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const showVillaPay =
    type === "villa" &&
    ["pending", "partially_paid", "awaiting_balance"].includes(vf.status);
  const showVillaCancel = type === "villa" && canCancel(villaRaw);

  const ebStatus = String(eventBookingItem?.status || "pending").toLowerCase();
  const showEventBookingAct =
    type === "event-booking" &&
    !linkedRequestForBooking &&
    ebStatus === "pending";

  const showRequestPay =
    type === "event-request" && reqStatusRaw === "approved" && !isRequestPaid;
  const showRequestCancel =
    type === "event-request" &&
    !isRequestPaid &&
    (reqStatusRaw === "pending" || reqStatusRaw === "approved");

  const busy =
    paying || cancelVilla.isPending || cancelEventMutation.isPending;

  const ebPackage = eventBookingItem?.villa_package || {};
  const ebPayment = eventBookingItem?.payment || null;
  const ebUnitLabel =
    ebPackage.type === "per_hour"
      ? `${eventBookingItem?.quantity ?? 1} jam`
      : `${eventBookingItem?.quantity ?? 1} paket`;

  return (
    <main className="va-paper" style={{ minHeight: "100vh" }}>
      {/* Header Band Rapi & Proporsional */}
      <header
        className="va-ink"
        style={{
          paddingTop: "6.5rem",
          paddingBottom: "2.5rem",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="va-wrap">
          <div style={{ marginBottom: "1.5rem" }}>
            <Link
              to="/riwayat-pesanan"
              state={{
                defaultTab:
                  type === "villa"
                    ? "villa"
                    : type === "event-booking"
                      ? "event"
                      : "request",
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.45rem",
                fontSize: "0.85rem",
                opacity: 0.85,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <ArrowLeft size={15} /> Kembali ke riwayat pesanan
            </Link>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: "1.5rem",
              flexWrap: "wrap",
            }}
          >
            <div>
              <span
                className="va-eyebrow"
                style={{ display: "block", marginBottom: "0.4rem" }}
              >
                {type === "villa" && "Detail Sewa Villa"}
                {type === "event-booking" && "Detail Event Booking"}
                {type === "event-request" && "Detail Request Event"}
              </span>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.85rem",
                  flexWrap: "wrap",
                }}
              >
                <h1
                  style={{
                    margin: 0,
                    fontSize: "clamp(1.65rem, 3.2vw, 2.35rem)",
                    fontWeight: 500,
                    lineHeight: 1.15,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {pageTitle}
                </h1>
                {activeStatus && (
                  <span
                    className="va-status"
                    data-status={activeStatus}
                    style={{ borderRadius: 0 }}
                  >
                    {LABEL[activeStatus] ?? activeStatus}
                  </span>
                )}
              </div>

              {createdAt && (
                <p
                  style={{
                    margin: "0.5rem 0 0",
                    fontSize: "0.88rem",
                    opacity: 0.72,
                  }}
                >
                  Dibuat pada {formatDateTime(createdAt)}
                </p>
              )}
            </div>

            <div
              style={{
                display: "flex",
                gap: "0.65rem",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              {/* <button
                type="button"
                className="va-btn va-btn--ghost"
                style={{ borderRadius: 0 }}
                onClick={handleCopyLink}
              >
                {copied ? <Check size={15} /> : <Share2 size={15} />}
                {copied ? "Link tersalin" : "Salin link"}
              </button> */}

              {showVillaPay && !confirmingCancel && (
                <button
                  type="button"
                  className="va-btn"
                  style={{ borderRadius: 0 }}
                  disabled={busy}
                  onClick={handlePayVilla}
                >
                  {paying && <Loader2 size={15} className="va-spin" />}
                  {vf.status === "pending"
                    ? "Bayar sekarang"
                    : "Bayar pelunasan"}
                </button>
              )}

              {showEventBookingAct && !confirmingCancel && (
                <button
                  type="button"
                  className="va-btn"
                  style={{ borderRadius: 0 }}
                  disabled={busy}
                  onClick={handlePayEventBooking}
                >
                  {paying && <Loader2 size={15} className="va-spin" />}
                  Bayar sekarang
                </button>
              )}

              {showRequestPay && !confirmingCancel && (
                <button
                  type="button"
                  className="va-btn"
                  style={{ borderRadius: 0 }}
                  disabled={busy}
                  onClick={handlePayEventRequest}
                >
                  {paying && <Loader2 size={15} className="va-spin" />}
                  Bayar sekarang
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <section style={{ padding: "2.5rem 0 4.5rem" }}>
        <div className="va-wrap">
          {/* ================= 1. DETAIL VILLA ================= */}
          {type === "villa" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "1.75rem",
                alignItems: "start",
              }}
            >
              {/* KOLOM KIRI */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.5rem",
                }}
              >
                <div>
                  <SectionHeader icon={Home} title="Informasi Unit & Jadwal" />
                  <InfoGrid
                    rows={[
                      ["Tipe Villa", vf.rentalTitle],
                      ["Durasi Menginap", vf.stay],
                      ["Check-in", formatDate(vf.checkIn)],
                      ["Check-out", formatDate(vf.checkOut)],
                    ]}
                  />
                </div>

                <div>
                  <SectionHeader
                    icon={Users}
                    title="Detail Tamu & Keperluan"
                  />
                  <InfoGrid
                    rows={[
                      [
                        "Tamu Menginap",
                        vf.guests ? `${vf.guests} orang` : "-",
                      ],
                      [
                        "Total Pengunjung",
                        visitorCount ? `${visitorCount} orang` : null,
                      ],
                      ["Keperluan Acara", vf.reason || "-"],
                      ["Jenis Pembayaran", paymentType],
                    ]}
                  />
                </div>

                {villaRaw.notes && (
                  <div>
                    <SectionHeader icon={FileText} title="Catatan Tambahan" />
                    <div style={CARD_BOX_STYLE}>
                      <p
                        className="va-text"
                        style={{ margin: 0, whiteSpace: "pre-line" }}
                      >
                        {villaRaw.notes}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* KOLOM KANAN */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.5rem",
                }}
              >
                <div>
                  <SectionHeader icon={Receipt} title="Rincian Biaya" />
                  <div
                    style={{
                      ...CARD_BOX_STYLE,
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                    }}
                  >
                    {baseRentPrice > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "0.92rem",
                        }}
                      >
                        <span className="va-muted">Sewa Villa ({vf.stay})</span>
                        <strong>{formatRupiah(baseRentPrice)}</strong>
                      </div>
                    )}

                    {vf.addons.length > 0 ? (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.5rem",
                          paddingTop: baseRentPrice > 0 ? "0.65rem" : 0,
                          borderTop:
                            baseRentPrice > 0
                              ? "1px dashed rgba(43, 30, 22, 0.15)"
                              : "none",
                        }}
                      >
                        <span
                          className="va-muted"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                          }}
                        >
                          Add-on Tambahan
                        </span>
                        {vf.addons.map((a, i) => {
                          const title =
                            a.addon?.title ??
                            a.title ??
                            `Add-on #${a.addon_id ?? a.id}`;
                          const qty = a.quantity ?? 1;
                          const unitPrice = Number(
                            a.price ?? a.addon?.price ?? 0,
                          );
                          const sub = Number(a.subtotal ?? unitPrice * qty);
                          return (
                            <div
                              key={a.id ?? i}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                fontSize: "0.9rem",
                              }}
                            >
                              <span>
                                {title}{" "}
                                <span className="va-muted">× {qty}</span>
                              </span>
                              <strong>
                                {sub > 0 ? formatRupiah(sub) : "Termasuk"}
                              </strong>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="va-muted" style={{ fontSize: "0.85rem" }}>
                        Tidak ada add-on tambahan.
                      </div>
                    )}

                    {(voucherCode || discountAmount > 0) && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: "0.9rem",
                          color: "#15803d",
                          paddingTop: "0.55rem",
                          borderTop: "1px dashed rgba(43, 30, 22, 0.15)",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.35rem",
                          }}
                        >
                          <Tag size={14} /> Diskon Voucher{" "}
                          {voucherCode ? `(${voucherCode})` : ""}
                        </span>
                        <strong>
                          {discountAmount > 0
                            ? `- ${formatRupiah(discountAmount)}`
                            : "Diterapkan"}
                        </strong>
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingTop: "0.85rem",
                        marginTop: "0.25rem",
                        borderTop: "1px solid rgba(43, 30, 22, 0.16)",
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>
                        Total Tagihan
                      </span>
                      <strong
                        className="va-price"
                        style={{ fontSize: "1.2rem" }}
                      >
                        {vf.total ? formatRupiah(vf.total) : "-"}
                      </strong>
                    </div>

                    {remainingBalance > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "0.85rem",
                          color: "#b45309",
                        }}
                      >
                        <span>Sisa Pelunasan</span>
                        <strong>{formatRupiah(remainingBalance)}</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <SectionHeader
                    icon={CreditCard}
                    title="Riwayat Transaksi Pembayaran"
                  />
                  {paymentsList.length === 0 ? (
                    <div
                      style={{ ...CARD_BOX_STYLE, fontSize: "0.86rem" }}
                      className="va-muted"
                    >
                      Belum ada riwayat transaksi tercatat.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.75rem",
                      }}
                    >
                      {paymentsList.map((p, i) => {
                        const pStatus = String(
                          p.status ?? "pending",
                        ).toLowerCase();
                        const pAmount = p.amount ?? p.gross_amount ?? 0;
                        const pType = p.payment_type
                          ? humanize(p.payment_type)
                          : `Pembayaran #${i + 1}`;
                        const pTime = p.paid_at ?? p.created_at;

                        return (
                          <div
                            key={p.id ?? i}
                            style={{
                              ...CARD_BOX_STYLE,
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "0.75rem",
                              flexWrap: "wrap",
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontSize: "0.98rem",
                                }}
                              >
                                {pAmount ? formatRupiah(pAmount) : "-"}
                              </div>
                              <div
                                className="va-muted"
                                style={{
                                  fontSize: "0.8rem",
                                  marginTop: "0.2rem",
                                }}
                              >
                                {pType}
                                {pTime ? ` · ${formatDateTime(pTime)}` : ""}
                              </div>
                            </div>
                            <span
                              className="va-status"
                              data-status={pStatus}
                              style={{ borderRadius: 0 }}
                            >
                              {LABEL[pStatus] ?? pStatus}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. DETAIL EVENT BOOKING ================= */}
          {type === "event-booking" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "1.75rem",
                alignItems: "start",
              }}
            >
              {/* KOLOM KIRI */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.5rem",
                }}
              >
                <div>
                  <SectionHeader
                    icon={Calendar}
                    title="Informasi Paket & Jadwal Event"
                  />
                  <InfoGrid
                    rows={[
                      [
                        "Paket Event",
                        eventBookingItem.title ||
                          ebPackage.title ||
                          "Paket event",
                      ],
                      ["Area / Subjudul", ebPackage.subtitle || null],
                      [
                        "Jumlah Tamu",
                        eventBookingItem.guest_count
                          ? `${eventBookingItem.guest_count} orang`
                          : "-",
                      ],
                      ["Durasi / Kuantitas", ebUnitLabel],
                      [
                        "Mulai Acara",
                        formatDateTime(eventBookingItem.start_at),
                      ],
                      [
                        "Selesai Acara",
                        formatDateTime(eventBookingItem.end_at),
                      ],
                    ]}
                  />
                </div>

                {linkedRequestForBooking?.id && (
                  <div
                    className="va-alert"
                    role="status"
                    style={{ borderRadius: 0 }}
                  >
                    <span>
                      Pesanan ini terhubung dengan pengajuan event Anda.{" "}
                      <Link
                        to={`/riwayat-pesanan/event-request/${linkedRequestForBooking.id}`}
                        className="va-link"
                      >
                        Lihat detail request <ArrowRight size={14} />
                      </Link>
                    </span>
                  </div>
                )}
              </div>

              {/* KOLOM KANAN */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.5rem",
                }}
              >
                <div>
                  <SectionHeader icon={Receipt} title="Rincian Biaya Event" />
                  <div
                    style={{
                      ...CARD_BOX_STYLE,
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.92rem",
                      }}
                    >
                      <span className="va-muted">Tarif Paket</span>
                      <strong>
                        {formatRupiah(
                          eventBookingItem.price ?? ebPackage.price ?? 0,
                        )}
                        {ebPackage.type === "per_hour" ? " / jam" : ""}
                      </strong>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.92rem",
                      }}
                    >
                      <span className="va-muted">Kuantitas</span>
                      <strong>{ebUnitLabel}</strong>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.92rem",
                      }}
                    >
                      <span className="va-muted">Sumber Pemesanan</span>
                      <strong>
                        {linkedRequestForBooking
                          ? "Pengajuan event"
                          : "Booking paket langsung"}
                      </strong>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingTop: "0.85rem",
                        marginTop: "0.25rem",
                        borderTop: "1px solid rgba(43, 30, 22, 0.16)",
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>
                        Total Tagihan
                      </span>
                      <strong
                        className="va-price"
                        style={{ fontSize: "1.2rem" }}
                      >
                        {formatRupiah(
                          eventBookingItem.total_price ??
                            eventBookingItem.price ??
                            ebPackage.price ??
                            0,
                        )}
                      </strong>
                    </div>
                  </div>
                </div>

                <div>
                  <SectionHeader
                    icon={CreditCard}
                    title="Informasi Pembayaran"
                  />
                  {ebPayment ? (
                    <div
                      style={{
                        ...CARD_BOX_STYLE,
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.85rem",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "0.75rem",
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "1rem" }}>
                            {formatRupiah(ebPayment.amount ?? 0)}
                          </div>
                          <div
                            className="va-muted"
                            style={{ fontSize: "0.78rem", marginTop: "0.2rem" }}
                          >
                            {ebPayment.order_id}
                          </div>
                        </div>
                        <span
                          className="va-status"
                          data-status={String(
                            ebPayment.status || "pending",
                          ).toLowerCase()}
                          style={{ borderRadius: 0 }}
                        >
                          {LABEL[String(ebPayment.status || "").toLowerCase()] ??
                            humanize(ebPayment.status)}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "0.75rem",
                          paddingTop: "0.75rem",
                          borderTop: "1px dashed rgba(43, 30, 22, 0.15)",
                          fontSize: "0.84rem",
                        }}
                      >
                        <div>
                          <span className="va-muted" style={{ display: "block", fontSize: "0.72rem" }}>
                            TIPE BAYAR
                          </span>
                          <strong>{humanize(ebPayment.kind || "full")}</strong>
                        </div>
                        <div>
                          <span className="va-muted" style={{ display: "block", fontSize: "0.72rem" }}>
                            {ebPayment.paid_at ? "DIBAYAR PADA" : "BATAS WAKTU BAYAR"}
                          </span>
                          <strong>
                            {ebPayment.paid_at
                              ? formatDateTime(ebPayment.paid_at)
                              : formatDateTime(
                                  ebPayment.expires_at ||
                                    eventBookingItem.expires_at,
                                )}
                          </strong>
                        </div>
                      </div>

                      {ebPayment.redirect_url &&
                        String(ebPayment.status).toLowerCase() === "pending" && (
                          <a
                            href={ebPayment.redirect_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="va-link"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.35rem",
                              fontSize: "0.84rem",
                              marginTop: "0.2rem",
                            }}
                          >
                            Buka halaman pembayaran Midtrans{" "}
                            <ExternalLink size={14} />
                          </a>
                        )}
                    </div>
                  ) : (
                    <div
                      style={{ ...CARD_BOX_STYLE, fontSize: "0.86rem" }}
                      className="va-muted"
                    >
                      Belum ada informasi pembayaran tercatat.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= 3. DETAIL EVENT REQUEST ================= */}
          {type === "event-request" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "1.75rem",
                alignItems: "start",
              }}
            >
              <div>
                <SectionHeader
                  icon={Calendar}
                  title="Jadwal & Anggaran Acara"
                />
                <InfoGrid
                  rows={[
                    ["Judul Acara", eventRequestItem.title],
                    [
                      "Jumlah Tamu",
                      eventRequestItem.guest_count
                        ? `${eventRequestItem.guest_count} orang`
                        : "-",
                    ],
                    ["Mulai Acara", formatDateTime(eventRequestItem.start_at)],
                    [
                      "Selesai Acara",
                      formatDateTime(eventRequestItem.end_at),
                    ],
                    [
                      "Budget Diajukan",
                      eventRequestItem.budget != null
                        ? formatRupiah(eventRequestItem.budget)
                        : null,
                    ],
                    [
                      "Harga Final Admin",
                      eventRequestItem.price != null
                        ? formatRupiah(eventRequestItem.price)
                        : "Menunggu penawaran",
                    ],
                  ]}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.25rem",
                }}
              >
                <div>
                  <SectionHeader
                    icon={FileText}
                    title="Konsep & Deskripsi Acara"
                  />
                  <div style={CARD_BOX_STYLE}>
                    <p
                      className="va-text"
                      style={{ margin: 0, whiteSpace: "pre-line" }}
                    >
                      {eventRequestItem.description ||
                        "Tidak ada deskripsi tambahan."}
                    </p>
                  </div>
                </div>

                {eventRequestItem.reject_reason && (
                  <div
                    className="va-alert"
                    role="alert"
                    style={{ borderRadius: 0 }}
                  >
                    <span>
                      <strong>Alasan penolakan:</strong>{" "}
                      {eventRequestItem.reject_reason}
                    </span>
                  </div>
                )}

                {linkedBookingForRequest?.id && (
                  <div
                    className="va-alert"
                    role="status"
                    style={{ borderRadius: 0 }}
                  >
                    <span>
                      Event booking terkait telah dibuat.{" "}
                      <Link
                        to={`/riwayat-pesanan/event-booking/${linkedBookingForRequest.id}`}
                        className="va-link"
                      >
                        Lihat event booking <ArrowRight size={14} />
                      </Link>
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Panel Pembatalan di Bagian Bawah Halaman */}
          {(showVillaCancel || showEventBookingAct || showRequestCancel) && (
            <div
              style={{
                marginTop: "2.25rem",
                paddingTop: "1.25rem",
                borderTop: "1px solid rgba(43, 30, 22, 0.14)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "1rem",
              }}
            >
              <span className="va-muted" style={{ fontSize: "0.88rem" }}>
                {confirmingCancel
                  ? "Apakah Anda yakin ingin membatalkan pesanan ini? Tindakan tidak dapat diurungkan."
                  : "Perlu membatalkan pesanan ini?"}
              </span>

              <div style={{ display: "flex", gap: "0.5rem" }}>
                {confirmingCancel ? (
                  <>
                    <button
                      type="button"
                      className="va-btn va-btn--sm"
                      style={{ borderRadius: 0 }}
                      disabled={busy}
                      onClick={() => {
                        if (type === "villa") {
                          cancelVilla.mutate(villaRaw, {
                            onSuccess: () => {
                              setConfirmingCancel(false);
                              refetchVilla();
                            },
                          });
                        } else if (type === "event-booking") {
                          cancelEventMutation.mutate(
                            `my-event-bookings/${eventBookingItem.id}/cancel`,
                          );
                        } else if (type === "event-request") {
                          cancelEventMutation.mutate(
                            `my-event-requests/${eventRequestItem.id}/cancel`,
                          );
                        }
                      }}
                    >
                      {busy && <Loader2 size={14} className="va-spin" />} Ya,
                      batalkan
                    </button>
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      style={{ borderRadius: 0 }}
                      disabled={busy}
                      onClick={() => setConfirmingCancel(false)}
                    >
                      Kembali
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="va-btn va-btn--ghost va-btn--sm"
                    style={{ borderRadius: 0 }}
                    disabled={busy}
                    onClick={() => setConfirmingCancel(true)}
                  >
                    Batalkan pesanan
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}