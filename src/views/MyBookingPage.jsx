import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  Calendar,
  CreditCard,
  Eye,
  FileText,
  Home,
  Loader2,
  Package,
  Receipt,
  Sparkles,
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
  useMyBookings,
} from "../hooks/useBooking";
import { loadSnap } from "../hooks/useSnap";
import SectionState from "../components/SectionState";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import "../assets/styles/villa.css";
import "../assets/styles/booking.css";

/* ---------- endpoint & key ---------- */
const EVENT_BOOKINGS_KEY = "my-event-bookings";
const EVENT_REQUESTS_KEY = "my-event-requests";
const eventBookingPayPath = (id) => `my-event-bookings/${id}/pay`;

/* ---------- format ---------- */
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

const PAID_STATUSES = ["paid", "settlement", "capture", "completed", "checked_in"];

/* ==========================================================
   Keterkaitan event booking <-> event request
   ========================================================== */
const toTime = (v) => {
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};
const pkgIdOf = (x) =>
  x?.villa_package_id ?? x?.villa_package?.id ?? x?.package?.id ?? null;

export const findLinkedRequest = (booking, requests) => {
  const directId =
    booking.event_request_id ?? booking.request_id ?? booking.event_request?.id;
  if (directId != null) {
    return (
      requests.find((r) => String(r.id) === String(directId)) ?? { id: directId }
    );
  }

  const start = toTime(booking.start_at);
  const end = toTime(booking.end_at);
  if (start === null || end === null) return null;

  return (
    requests.find((r) => {
      if (toTime(r.start_at) !== start || toTime(r.end_at) !== end) return false;
      if (Number(r.guest_count) !== Number(booking.guest_count)) return false;
      const rp = pkgIdOf(r);
      const bp = pkgIdOf(booking);
      return rp == null || bp == null || String(rp) === String(bp);
    }) ?? null
  );
};

/* ---------- pembayaran Midtrans ---------- */
const snapTokenFrom = (body) => {
  const d = body?.data ?? body;
  return (
    d?.snap_token ??
    d?.payments?.find((p) => p.status === "pending")?.snap_token ??
    d?.payments?.[0]?.snap_token ??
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

function useEventAction({ path, success, invalidate }) {
  const { put } = useFetch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const resp = await put(path, {});
      if (!resp.status) throw new Error(errorText(resp.error));
      return resp.data;
    },
    onSuccess: () => {
      toast.success(success);
      invalidate.forEach((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      );
    },
    onError: (err) => toast.error(err.message),
  });
}

/* ---------- kerangka kartu & kontrol bersama ---------- */
function Shell({
  title,
  tags,
  subtitle,
  status,
  fields,
  notice,
  note,
  actions,
  focused,
  cardRef,
}) {
  return (
    <article
      className="va-bk"
      data-focus={focused ? "true" : undefined}
      ref={cardRef}
    >
      <div className="va-bk__head">
        <div>
          <div className="va-bk__title">
            <span className="va-bk__code">{title}</span>
            {tags}
          </div>
          <div
            className="va-muted"
            style={{ fontSize: "0.78rem", marginTop: "0.25rem" }}
          >
            {subtitle}
          </div>
        </div>
        <span className="va-status" data-status={status}>
          {LABEL[status] ?? (status || "-")}
        </span>
      </div>

      <dl className="va-bk__body">
        {fields
          .filter(([, v]) => v !== undefined && v !== null)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>

      {notice && <div className="va-bk__notice">{notice}</div>}

      <div className="va-bk__foot">
        <span className="va-text">{note}</span>
        <div className="va-bk__actions">{actions}</div>
      </div>
    </article>
  );
}

function CancelControls({
  confirming,
  setConfirming,
  onConfirm,
  pending,
  disabled,
  label = "Batalkan",
}) {
  if (confirming) {
    return (
      <>
        <button
          type="button"
          className="va-btn va-btn--sm"
          disabled={disabled}
          onClick={onConfirm}
        >
          {pending ? <Loader2 size={14} className="va-spin" /> : null} Ya,
          batalkan
        </button>
        <button
          type="button"
          className="va-btn va-btn--ghost va-btn--sm"
          disabled={disabled}
          onClick={() => setConfirming(false)}
        >
          Kembali
        </button>
      </>
    );
  }
  return (
    <button
      type="button"
      className="va-btn va-btn--ghost va-btn--sm"
      disabled={disabled}
      onClick={() => setConfirming(true)}
    >
      {label}
    </button>
  );
}

const DetailButton = ({ onClick }) => (
  <button
    type="button"
    className="va-btn va-btn--ghost va-btn--sm"
    onClick={onClick}
  >
    <Eye size={15} /> Detail
  </button>
);

/* ==========================================================
   1) Sewa villa
   ========================================================== */
function VillaCard({ raw, onViewDetail }) {
  const f = bookingFields(raw);
  const { get, post } = useFetch();
  const queryClient = useQueryClient();
  const cancel = useCancelBooking();
  const [confirming, setConfirming] = useState(false);
  const [paying, setPaying] = useState(false);

  const busy = cancel.isPending || paying;
  const showPay = ["pending", "partially_paid", "awaiting_balance"].includes(
    f.status,
  );

  const handlePay = async () => {
    try {
      setPaying(true);
      let token = null;

      if (f.status === "pending") {
        const resp = await get(`bookings/${raw.id}`);
        token = resp.status ? snapTokenFrom(resp.data) : null;
        token = token || f.snapToken;
      } else {
        const resp = await post(`my-bookings/${raw.id}/balance`);
        if (!resp.status)
          throw new Error(
            errorText(resp.error) || "Gagal memproses pelunasan.",
          );
        token = snapTokenFrom(resp.data);
      }
      if (!token) throw new Error("Token pembayaran tidak ditemukan.");

      await payWithSnap(token, () =>
        queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY }),
      );
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  return (
    <Shell
      title={f.code}
      subtitle={`Dipesan: ${formatDateTime(f.createdAt)}`}
      status={f.status}
      fields={[
        ["Tipe sewa", f.rentalTitle],
        ["Check-in", formatDate(f.checkIn)],
        ["Check-out", formatDate(f.checkOut)],
        ["Durasi", f.stay],
        ["Jumlah tamu", f.guests ? `${f.guests} orang` : "-"],
        ["Total harga", f.total ? formatRupiah(f.total) : "-"],
      ]}
      note={
        confirming
          ? "Batalkan pemesanan ini? Tindakan tidak dapat diurungkan."
          : showPay
            ? "Selesaikan pembayaran atau pelunasan tagihan Anda."
            : "Pesanan sedang diproses atau sudah selesai."
      }
      actions={
        <>
          <DetailButton
            onClick={() => onViewDetail({ type: "villa", data: raw })}
          />
          {!confirming && showPay && (
            <button
              type="button"
              className="va-btn va-btn--sm"
              disabled={busy}
              onClick={handlePay}
            >
              {paying ? <Loader2 size={14} className="va-spin" /> : null}
              {f.status === "pending" ? "Bayar sekarang" : "Bayar pelunasan"}
            </button>
          )}
          {canCancel(raw) && (
            <CancelControls
              confirming={confirming}
              setConfirming={setConfirming}
              pending={cancel.isPending}
              disabled={busy}
              onConfirm={() =>
                cancel.mutate(raw, { onSettled: () => setConfirming(false) })
              }
            />
          )}
        </>
      }
    />
  );
}

/* ==========================================================
   2) Event booking
   ========================================================== */
function EventBookingCard({
  raw,
  linkedRequest,
  onViewDetail,
  onGoToRequest,
}) {
  const queryClient = useQueryClient();
  const { put } = useFetch();
  const [confirming, setConfirming] = useState(false);
  const [paying, setPaying] = useState(false);

  const pkg = raw.villa_package || raw.package || {};
  const status = String(raw.status || "pending").toLowerCase();
  const total = raw.total_price ?? raw.price ?? pkg.price ?? 0;
  const fromRequest = Boolean(linkedRequest);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: [EVENT_BOOKINGS_KEY] });

  const cancel = useEventAction({
    path: `my-event-bookings/${raw.id}/cancel`,
    success: "Event booking dibatalkan.",
    invalidate: [EVENT_BOOKINGS_KEY],
  });

  const handlePay = async () => {
    try {
      setPaying(true);
      const resp = await put(eventBookingPayPath(raw.id), {});
      if (!resp.status)
        throw new Error(
          errorText(resp.error) || "Gagal memproses pembayaran event.",
        );
      const token = snapTokenFrom(resp.data);
      if (!token) throw new Error("Token pembayaran tidak ditemukan.");
      await payWithSnap(token, refresh);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const busy = paying || cancel.isPending;
  const canActDirectly = !fromRequest && status === "pending";

  return (
    <Shell
      title={raw.booking_code || `EVENT-#${raw.id}`}
      tags={
        fromRequest && (
          <span className="va-bk__tag">
            <Sparkles size={12} /> Dari request event
          </span>
        )
      }
      subtitle={`Dipesan: ${formatDateTime(raw.created_at)}`}
      status={status}
      fields={[
        [
          "Paket event",
          raw.title || pkg.title || raw.package_title || "Paket event",
        ],
        ["Mulai acara", formatDateTime(raw.start_at)],
        ["Selesai acara", formatDateTime(raw.end_at)],
        ["Jumlah tamu", raw.guest_count ? `${raw.guest_count} orang` : "-"],
        ["Total harga", total ? formatRupiah(total) : "-"],
      ]}
      notice={
        fromRequest && status === "pending" ? (
          <div className="va-alert" role="status">
            <span>
              Pesanan ini berasal dari pengajuan event, jadi pembayarannya
              dilakukan di tab Request event.{" "}
              <button
                type="button"
                className="va-link"
                onClick={() => onGoToRequest(linkedRequest.id)}
              >
                Buka request <ArrowRight size={14} />
              </button>
            </span>
          </div>
        ) : null
      }
      note={
        confirming
          ? "Batalkan event booking ini?"
          : canActDirectly
            ? "Selesaikan pembayaran event booking Anda."
            : fromRequest
              ? "Status mengikuti pengajuan event terkait."
              : "Pesanan sedang diproses atau sudah selesai."
      }
      actions={
        <>
          <DetailButton
            onClick={() =>
              onViewDetail({ type: "event-booking", data: raw, linkedRequest })
            }
          />
          {canActDirectly && !confirming && (
            <button
              type="button"
              className="va-btn va-btn--sm"
              disabled={busy}
              onClick={handlePay}
            >
              {paying ? <Loader2 size={14} className="va-spin" /> : null} Bayar
              sekarang
            </button>
          )}
          {canActDirectly && (
            <CancelControls
              confirming={confirming}
              setConfirming={setConfirming}
              pending={cancel.isPending}
              disabled={busy}
              onConfirm={() =>
                cancel.mutate(undefined, {
                  onSettled: () => setConfirming(false),
                })
              }
            />
          )}
        </>
      }
    />
  );
}

/* ==========================================================
   3) Request event
   ========================================================== */
function EventRequestCard({ raw, focused, linkedBooking, onViewDetail }) {
  const queryClient = useQueryClient();
  const { put } = useFetch();
  const [confirming, setConfirming] = useState(false);
  const [paying, setPaying] = useState(false);
  const cardRef = useRef(null);

  useEffect(() => {
    if (focused)
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focused]);

  const pkgObj = raw.villa_package || raw.package;
  const pkgId = raw.villa_package_id ?? pkgObj?.id;
  const isCustom =
    raw.custom === true || (raw.budget != null && !pkgId && !pkgObj);
  const status = String(raw.status || "pending").toLowerCase();

  // Cek apakah sudah dibayar dari status request, payment, maupun event booking terkait
  const linkedStatus = String(linkedBooking?.status || "").toLowerCase();
  const paymentStatus = String(
    raw.payment_status || raw.payment?.status || "",
  ).toLowerCase();
  const hasPaidPayment = Array.isArray(raw.payments)
    ? raw.payments.some((p) =>
        PAID_STATUSES.includes(String(p.status || "").toLowerCase()),
      )
    : false;
  const hasPaidLinkedPayment = Array.isArray(linkedBooking?.payments)
    ? linkedBooking.payments.some((p) =>
        PAID_STATUSES.includes(String(p.status || "").toLowerCase()),
      )
    : false;

  const isPaid =
    PAID_STATUSES.includes(status) ||
    PAID_STATUSES.includes(linkedStatus) ||
    PAID_STATUSES.includes(paymentStatus) ||
    hasPaidPayment ||
    hasPaidLinkedPayment;

  const displayStatus = isPaid ? "paid" : status;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [EVENT_REQUESTS_KEY] });
    queryClient.invalidateQueries({ queryKey: [EVENT_BOOKINGS_KEY] });
  };

  const cancel = useEventAction({
    path: `my-event-requests/${raw.id}/cancel`,
    success: "Pengajuan event berhasil dibatalkan.",
    invalidate: [EVENT_REQUESTS_KEY, EVENT_BOOKINGS_KEY],
  });

  const handlePay = async () => {
    try {
      setPaying(true);
      const resp = await put(`my-event-requests/${raw.id}/pay`, {});
      if (!resp.status)
        throw new Error(
          errorText(resp.error) || "Gagal memproses pembayaran pengajuan event.",
        );

      const data = resp.data?.data ?? resp.data;
      const token = snapTokenFrom(resp.data);
      if (!token) {
        if (data?.redirect_url) {
          window.location.href = data.redirect_url;
          return;
        }
        throw new Error("Token pembayaran tidak ditemukan.");
      }
      await payWithSnap(token, refresh);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const busy = paying || cancel.isPending;
  const canPay = status === "approved" && !isPaid;
  const canCancelRequest =
    !isPaid && (status === "pending" || status === "approved");

  const price = raw.price
    ? formatRupiah(raw.price)
    : isCustom
      ? raw.budget
        ? `Budget: ${formatRupiah(raw.budget)}`
        : "-"
      : pkgObj?.price
        ? formatRupiah(pkgObj.price)
        : "Sesuai paket";

  return (
    <Shell
      cardRef={cardRef}
      focused={focused}
      title={raw.title || `REQ-#${raw.id}`}
      tags={
        <span className="va-bk__tag">
          {isCustom ? (
            <>
              <Sparkles size={12} /> Custom event
            </>
          ) : (
            <>
              <Package size={12} /> {pkgObj?.title || "Paket event"}
            </>
          )}
        </span>
      }
      subtitle={`Diajukan: ${formatDateTime(raw.created_at)}`}
      status={displayStatus}
      fields={[
        ["Mulai acara", formatDateTime(raw.start_at)],
        ["Selesai acara", formatDateTime(raw.end_at)],
        ["Jumlah tamu", raw.guest_count ? `${raw.guest_count} orang` : "-"],
        [
          raw.price
            ? "Harga final"
            : isCustom
              ? "Budget diajukan"
              : "Tarif paket",
          price,
        ],
      ]}
      notice={
        status === "rejected" && raw.reject_reason ? (
          <div className="va-alert" role="alert">
            <span>
              <strong>Alasan penolakan:</strong> {raw.reject_reason}
            </span>
          </div>
        ) : null
      }
      note={
        confirming
          ? "Batalkan pengajuan acara ini?"
          : isPaid
            ? "Pembayaran pengajuan acara telah diterima."
            : canPay
              ? "Pengajuan disetujui! Silakan lakukan pembayaran."
              : status === "pending"
                ? "Menunggu konfirmasi dan review dari admin."
                : "Lihat detail pengajuan acara Anda."
      }
      actions={
        <>
          <DetailButton
            onClick={() =>
              onViewDetail({
                type: "event-request",
                data: raw,
                linkedBooking,
                isPaid,
              })
            }
          />
          {canPay && !confirming && (
            <button
              type="button"
              className="va-btn va-btn--sm"
              disabled={busy}
              onClick={handlePay}
            >
              {paying ? <Loader2 size={14} className="va-spin" /> : null} Bayar
              sekarang
            </button>
          )}
          {canCancelRequest && (
            <CancelControls
              confirming={confirming}
              setConfirming={setConfirming}
              pending={cancel.isPending}
              disabled={busy}
              onConfirm={() =>
                cancel.mutate(undefined, {
                  onSettled: () => setConfirming(false),
                })
              }
            />
          )}
        </>
      }
    />
  );
}

/* ---------- Komponen UI Pembantu untuk Modal Detail ---------- */
const CARD_BOX_STYLE = {
  padding: "1.1rem 1.25rem",
  borderRadius: "12px",
  background: "rgba(0,0,0,0.025)",
  border: "1px solid rgba(0,0,0,0.07)",
};

function SectionHeader({ icon: Icon, title }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.45rem",
        marginBottom: "0.65rem",
      }}
    >
      {Icon && <Icon size={15} className="va-muted" />}
      <span
        className="va-label"
        style={{ margin: 0, fontSize: "0.78rem", letterSpacing: "0.05em" }}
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
          columns === 2 ? "repeat(auto-fit, minmax(175px, 1fr))" : "1fr",
        gap: "0.85rem 1.25rem",
        margin: 0,
      }}
    >
      {validRows.map(([label, value]) => (
        <div
          key={label}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.2rem",
          }}
        >
          <dt
            className="va-muted"
            style={{
              fontSize: "0.75rem",
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {label}
          </dt>
          <dd style={{ margin: 0, fontWeight: 600, fontSize: "0.94rem" }}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ==========================================================
   Halaman
   ========================================================== */
export default function MyBookingsPage() {
  const { user } = useAuth();
  const { get } = useFetch();

  const [activeTab, setActiveTab] = useState("villa");
  const [modalTarget, setModalTarget] = useState(null);
  const [focusRequestId, setFocusRequestId] = useState(null);

  const enabled = Boolean(user);

  const {
    data: bookings = [],
    isLoading: loadingVilla,
    isError: errorVilla,
    error: errVilla,
  } = useMyBookings({ enabled });

  const listQuery = (key, path, failMessage) => ({
    queryKey: [key],
    enabled,
    queryFn: async () => {
      const resp = await get(`${path}?unpage=true&sort=desc`);
      if (!resp.status) throw new Error(errorText(resp.error) || failMessage);
      const raw = resp.data?.data ?? resp.data;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const {
    data: eventBookings = [],
    isLoading: loadingEvent,
    isError: errorEvent,
    error: errEvent,
  } = useQuery(
    listQuery(
      EVENT_BOOKINGS_KEY,
      "my-event-bookings",
      "Gagal memuat event bookings",
    ),
  );

  const {
    data: eventRequests = [],
    isLoading: loadingRequest,
    isError: errorRequest,
    error: errRequest,
  } = useQuery(
    listQuery(
      EVENT_REQUESTS_KEY,
      "my-event-requests",
      "Gagal memuat event requests",
    ),
  );

  const linkedByBooking = useMemo(
    () =>
      new Map(
        eventBookings.map((eb) => [eb.id, findLinkedRequest(eb, eventRequests)]),
      ),
    [eventBookings, eventRequests],
  );

  const bookingByRequestId = useMemo(() => {
    const map = new Map();
    for (const eb of eventBookings) {
      const req = linkedByBooking.get(eb.id);
      if (req?.id != null) {
        map.set(String(req.id), eb);
      }
    }
    return map;
  }, [eventBookings, linkedByBooking]);

  const { data: villaDetail, isFetching: fetchingVilla } = useQuery({
    queryKey: ["booking-detail", modalTarget?.data?.id],
    enabled: modalTarget?.type === "villa" && Boolean(modalTarget?.data?.id),
    queryFn: async () => {
      const resp = await get(`bookings/${modalTarget.data.id}`);
      if (!resp.status)
        throw new Error(errorText(resp.error) || "Gagal memuat detail");
      return resp.data;
    },
  });

  const { data: requestDetail, isFetching: fetchingRequest } = useQuery({
    queryKey: ["event-request-detail", modalTarget?.data?.id],
    enabled:
      modalTarget?.type === "event-request" && Boolean(modalTarget?.data?.id),
    queryFn: async () => {
      const resp = await get(`event-requests/${modalTarget.data.id}`);
      if (!resp.status) return modalTarget.data;
      return resp.data?.data ?? resp.data;
    },
  });

  if (!user) return <Navigate to="/login" replace />;

  const isLoading = loadingVilla || loadingEvent || loadingRequest;
  const firstError = errVilla || errEvent || errRequest;

  if (isLoading)
    return <SectionState tone="paper" full label="Memuat riwayat pesanan Anda…" />;
  if (errorVilla || errorEvent || errorRequest) {
    return (
      <SectionState
        tone="paper"
        full
        label="Pesanan gagal dimuat"
        error={firstError?.message}
      />
    );
  }

  const goToRequest = (requestId) => {
    setFocusRequestId(requestId);
    setActiveTab("request");
  };

  const tabs = [
    { key: "villa", label: "Sewa villa", count: bookings.length },
    { key: "event", label: "Event booking", count: eventBookings.length },
    { key: "request", label: "Request event", count: eventRequests.length },
  ];

  const empty = {
    villa: {
      title: "Belum ada pesanan villa",
      text: "Pesanan menginap Anda akan tampil di sini setelah melakukan pemesanan.",
      to: "/booking",
      cta: "Mulai pesan",
    },
    event: {
      title: "Belum ada event booking",
      text: "Pemesanan paket event langsung akan tampil di sini.",
      to: "/#paket",
      cta: "Lihat paket event",
    },
    request: {
      title: "Belum ada pengajuan event",
      text: "Pengajuan paket custom atau request acara khusus Anda akan tampil di sini.",
      to: "/#paket",
      cta: "Ajukan acara",
    },
  };

  const lists = {
    villa: bookings,
    event: eventBookings,
    request: eventRequests,
  };
  const current = lists[activeTab];

  const target = modalTarget;
  const villaData = {
    ...target?.data,
    ...(villaDetail?.data ?? villaDetail ?? {}),
  };
  const vf = bookingFields(villaData);
  const requestData = requestDetail || target?.data;

  // Ekstrak rincian tambahan villa dari response API
  const visitorCount = villaData.visitor_count ?? null;
  const paymentType = villaData.payment_type
    ? String(villaData.payment_type).toLowerCase() === "deposit"
      ? "Deposit (DP 10%)"
      : "Full Payment (Lunas)"
    : null;
  const voucherCode =
    villaData.voucher_code ?? villaData.voucher?.code ?? null;
  const discountAmount = Number(
    villaData.discount_amount ?? villaData.voucher_discount ?? 0,
  );
  const baseRentPrice = Number(
    villaData.base_price ?? villaData.rental_price ?? villaData.subtotal ?? 0,
  );
  const paymentsList = Array.isArray(villaData.payments)
    ? villaData.payments
    : [];
  const totalPaid = paymentsList
    .filter((p) =>
      ["paid", "settlement", "capture"].includes(
        String(p.status ?? "").toLowerCase(),
      ),
    )
    .reduce((sum, p) => sum + Number(p.amount ?? p.gross_amount ?? 0), 0);
  const remainingBalance =
    vf.total && totalPaid > 0 && totalPaid < Number(vf.total)
      ? Number(vf.total) - totalPaid
      : 0;

  const activeStatus =
    target?.type === "villa"
      ? vf.status
      : target?.type === "event-booking"
        ? String(target.data.status || "pending").toLowerCase()
        : target?.type === "event-request"
          ? target.isPaid
            ? "paid"
            : String(requestData?.status || "pending").toLowerCase()
          : "";

  const activeCreatedAt =
    target?.type === "villa"
      ? vf.createdAt
      : target?.type === "event-booking"
        ? target.data.created_at
        : target?.type === "event-request"
          ? requestData?.created_at
          : null;

  const dialogTitle =
    target?.type === "villa"
      ? vf.code
      : target?.type === "event-booking"
        ? target.data.booking_code || `EVENT-#${target.data.id}`
        : target?.type === "event-request"
          ? requestData?.title || `REQ-#${target.data.id}`
          : "";

  return (
    <main className="va-paper">
      <header className="va-ink va-page-hero">
        <div className="va-wrap va-page-hero__inner">
          <div>
            <span className="va-eyebrow">Akun saya</span>
            <h1 className="va-page-hero__title">Riwayat pesanan</h1>
          </div>
          <p className="va-lead">
            Pantau status pemesanan villa, event booking, dan pengajuan acara
            khusus Anda di satu tempat.
          </p>
        </div>
      </header>

      <section className="va-section">
        <div className="va-wrap">
          <div className="va-tabs" role="tablist" aria-label="Jenis pesanan">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={activeTab === t.key}
                className="va-tab"
                onClick={() => setActiveTab(t.key)}
              >
                {t.label} <span className="va-muted">({t.count})</span>
              </button>
            ))}
          </div>

          {current.length === 0 ? (
            <div className="va-empty">
              <strong>{empty[activeTab].title}</strong>
              <p className="va-text">{empty[activeTab].text}</p>
              <Link
                to={empty[activeTab].to}
                className="va-btn"
                style={{ marginTop: "1rem" }}
              >
                {empty[activeTab].cta}
              </Link>
            </div>
          ) : (
            <div className="va-bk-list">
              {activeTab === "villa" &&
                bookings.map((b) => (
                  <VillaCard
                    key={b.id}
                    raw={b}
                    onViewDetail={setModalTarget}
                  />
                ))}

              {activeTab === "event" &&
                eventBookings.map((eb) => (
                  <EventBookingCard
                    key={eb.id}
                    raw={eb}
                    linkedRequest={linkedByBooking.get(eb.id)}
                    onViewDetail={setModalTarget}
                    onGoToRequest={goToRequest}
                  />
                ))}

              {activeTab === "request" &&
                eventRequests.map((er) => (
                  <EventRequestCard
                    key={er.id}
                    raw={er}
                    linkedBooking={bookingByRequestId.get(String(er.id))}
                    focused={String(er.id) === String(focusRequestId)}
                    onViewDetail={setModalTarget}
                  />
                ))}
            </div>
          )}
        </div>
      </section>

      {/* Dialog Detail Lengkap (2 Kolom Proporsional) */}
      <Dialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setModalTarget(null)}
      >
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "980px",
            width: "95vw",
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            padding: 0,
            overflow: "hidden",
            zIndex: 9999,
          }}
        >
          {/* Header Modal */}
          <DialogHeader
            style={{
              padding: "1.25rem 1.5rem",
              borderBottom: "1px solid rgba(0,0,0,0.08)",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "1rem",
                paddingRight: "1.75rem",
                flexWrap: "wrap",
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.65rem",
                    flexWrap: "wrap",
                  }}
                >
                  <DialogTitle
                    className="va-modal__title"
                    style={{ margin: 0 }}
                  >
                    {dialogTitle}
                  </DialogTitle>
                  {activeStatus && (
                    <span className="va-status" data-status={activeStatus}>
                      {LABEL[activeStatus] ?? activeStatus}
                    </span>
                  )}
                </div>
                <DialogDescription
                  className="va-modal__desc"
                  style={{ marginTop: "0.3rem" }}
                >
                  {activeCreatedAt
                    ? `Dibuat pada ${formatDateTime(activeCreatedAt)} · `
                    : ""}
                  {target?.type === "villa" &&
                    "Rincian reservasi villa, add-on, dan riwayat pembayaran."}
                  {target?.type === "event-booking" &&
                    "Rincian jadwal pelaksanaan event dan biaya yang dipesan."}
                  {target?.type === "event-request" &&
                    "Konsep acara, jadwal, serta status penawaran dan pembayaran."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Body Modal */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "1.5rem",
            }}
          >
            {/* ================= 1. DETAIL VILLA ================= */}
            {target?.type === "villa" &&
              (fetchingVilla ? (
                <div className="va-state" style={{ minHeight: "12rem" }}>
                  <Loader2 className="va-spin" size={26} />
                  <p>Memuat rincian pesanan…</p>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
                    gap: "1.5rem",
                    alignItems: "start",
                  }}
                >
                  {/* KOLOM KIRI: Informasi Menginap & Tamu */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "1.25rem",
                    }}
                  >
                    <div>
                      <SectionHeader
                        icon={Home}
                        title="Informasi Unit & Jadwal"
                      />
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

                    {villaData.notes && (
                      <div>
                        <SectionHeader icon={FileText} title="Catatan Tambahan" />
                        <div style={CARD_BOX_STYLE}>
                          <p
                            className="va-text"
                            style={{ margin: 0, whiteSpace: "pre-line" }}
                          >
                            {villaData.notes}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* KOLOM KANAN: Rincian Biaya, Add-on & Riwayat Transaksi */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "1.25rem",
                    }}
                  >
                    {/* Rincian Biaya & Add-on */}
                    <div>
                      <SectionHeader icon={Receipt} title="Rincian Biaya" />
                      <div
                        style={{
                          ...CARD_BOX_STYLE,
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.65rem",
                        }}
                      >
                        {baseRentPrice > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "0.9rem",
                            }}
                          >
                            <span className="va-muted">
                              Sewa Villa ({vf.stay})
                            </span>
                            <strong>{formatRupiah(baseRentPrice)}</strong>
                          </div>
                        )}

                        {vf.addons.length > 0 ? (
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "0.45rem",
                              paddingTop: baseRentPrice > 0 ? "0.5rem" : 0,
                              borderTop:
                                baseRentPrice > 0
                                  ? "1px dashed rgba(0,0,0,0.1)"
                                  : "none",
                            }}
                          >
                            <span
                              className="va-muted"
                              style={{ fontSize: "0.78rem", fontWeight: 600 }}
                            >
                              Add-on Tambahan:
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
                              const sub = Number(
                                a.subtotal ?? unitPrice * qty,
                              );
                              return (
                                <div
                                  key={a.id ?? i}
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    fontSize: "0.88rem",
                                  }}
                                >
                                  <span>
                                    {title}{" "}
                                    <span className="va-muted">× {qty}</span>
                                  </span>
                                  <span>
                                    {sub > 0 ? formatRupiah(sub) : "Termasuk"}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div
                            className="va-muted"
                            style={{ fontSize: "0.84rem" }}
                          >
                            Tidak ada add-on tambahan.
                          </div>
                        )}

                        {(voucherCode || discountAmount > 0) && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              fontSize: "0.88rem",
                              color: "#15803d",
                              paddingTop: "0.45rem",
                              borderTop: "1px dashed rgba(0,0,0,0.1)",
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
                            paddingTop: "0.65rem",
                            marginTop: "0.2rem",
                            borderTop: "1px solid rgba(0,0,0,0.1)",
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>Total Tagihan</span>
                          <strong
                            className="va-price"
                            style={{ fontSize: "1.15rem" }}
                          >
                            {vf.total ? formatRupiah(vf.total) : "-"}
                          </strong>
                        </div>

                        {remainingBalance > 0 && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "0.84rem",
                              color: "#b45309",
                            }}
                          >
                            <span>Sisa Pelunasan</span>
                            <strong>{formatRupiah(remainingBalance)}</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Riwayat Transaksi Pembayaran */}
                    <div>
                      <SectionHeader
                        icon={CreditCard}
                        title="Riwayat Transaksi Pembayaran"
                      />
                      {paymentsList.length === 0 ? (
                        <div
                          style={{
                            ...CARD_BOX_STYLE,
                            fontSize: "0.85rem",
                          }}
                          className="va-muted"
                        >
                          Belum ada riwayat transaksi tercatat.
                        </div>
                      ) : (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.65rem",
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
                                      fontSize: "0.95rem",
                                    }}
                                  >
                                    {pAmount ? formatRupiah(pAmount) : "-"}
                                  </div>
                                  <div
                                    className="va-muted"
                                    style={{
                                      fontSize: "0.78rem",
                                      marginTop: "0.15rem",
                                    }}
                                  >
                                    {pType}
                                    {pTime ? ` · ${formatDateTime(pTime)}` : ""}
                                  </div>
                                </div>
                                <span
                                  className="va-status"
                                  data-status={pStatus}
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
              ))}

            {/* ================= 2. DETAIL EVENT BOOKING ================= */}
            {target?.type === "event-booking" && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
                  gap: "1.5rem",
                  alignItems: "start",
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
                        target.data.title ||
                          target.data.villa_package?.title ||
                          target.data.package_title ||
                          "Paket event",
                      ],
                      [
                        "Jumlah Tamu",
                        target.data.guest_count
                          ? `${target.data.guest_count} orang`
                          : "-",
                      ],
                      ["Mulai Acara", formatDateTime(target.data.start_at)],
                      ["Selesai Acara", formatDateTime(target.data.end_at)],
                    ]}
                  />
                </div>

                <div>
                  <SectionHeader icon={Receipt} title="Ringkasan Biaya & Asal" />
                  <InfoGrid
                    columns={1}
                    rows={[
                      [
                        "Total Biaya Event",
                        formatRupiah(
                          target.data.total_price ??
                            target.data.price ??
                            target.data.villa_package?.price ??
                            0,
                        ),
                      ],
                      [
                        "Sumber Pemesanan",
                        target.linkedRequest
                          ? `Pengajuan event${
                              target.linkedRequest.title
                                ? `: ${target.linkedRequest.title}`
                                : ""
                            } (pembayaran dilakukan di tab Request event)`
                          : "Booking paket langsung",
                      ],
                    ]}
                  />
                </div>
              </div>
            )}

            {/* ================= 3. DETAIL EVENT REQUEST ================= */}
            {target?.type === "event-request" &&
              (fetchingRequest ? (
                <div className="va-state" style={{ minHeight: "12rem" }}>
                  <Loader2 className="va-spin" size={26} />
                  <p>Memuat detail pengajuan…</p>
                </div>
              ) : (
                requestData && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(360px, 1fr))",
                      gap: "1.5rem",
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
                          ["Judul Acara", requestData.title],
                          [
                            "Jumlah Tamu",
                            requestData.guest_count
                              ? `${requestData.guest_count} orang`
                              : "-",
                          ],
                          ["Mulai Acara", formatDateTime(requestData.start_at)],
                          [
                            "Selesai Acara",
                            formatDateTime(requestData.end_at),
                          ],
                          [
                            "Budget Diajukan",
                            requestData.budget != null
                              ? formatRupiah(requestData.budget)
                              : null,
                          ],
                          [
                            "Harga Final Admin",
                            requestData.price != null
                              ? formatRupiah(requestData.price)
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
                            {requestData.description ||
                              "Tidak ada deskripsi tambahan."}
                          </p>
                        </div>
                      </div>

                      {requestData.reject_reason && (
                        <div className="va-alert" role="alert">
                          <span>
                            <strong>Alasan penolakan:</strong>{" "}
                            {requestData.reject_reason}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              ))}
          </div>

          {/* Footer Modal */}
          <DialogFooter
            style={{
              padding: "1rem 1.5rem",
              borderTop: "1px solid rgba(0,0,0,0.08)",
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost"
              onClick={() => setModalTarget(null)}
            >
              Tutup
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}