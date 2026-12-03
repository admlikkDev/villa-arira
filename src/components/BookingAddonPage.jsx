import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Minus,
  Plus,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import useFetch from "../hooks/useFetch";
import {
  useVillaList,
  formatRupiah,
  toArray,
} from "../hooks/Usevillaquery";
import {
  BOOKING_PATH,
  errorText,
  useCancelBooking,
} from "../hooks/useBooking";
import { loadSnap } from "../hooks/useSnap";
import { countNights, eachDay, stayLabel } from "../hooks/stay";
import SectionState from "../components/SectionState";
import "../assets/styles/villa.css";
import "../assets/styles/booking.css";

const DRAFT_KEY = "va-booking-draft";
const ADDONS_KEY = "va-booking-addons";
const CREATED_KEY = "va-booking-created";

const readJson = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};
const writeJson = (key, value) => {
  try {
    if (value === null || value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* abaikan */
  }
};

const formatDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const humanize = (s) =>
  String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

const ALIAS = {
  regular: "reguler",
  longweekend: "long_weekend",
  highseason: "high_season",
};
const seasonKey = (s) => {
  const k = String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return ALIAS[k] ?? k;
};

const dayTypeOf = (d) =>
  [5, 6, 0].includes(d.getDay()) ? "weekend" : "weekday";

const seasonFor = (iso, seasons) => {
  const hit = (seasons ?? []).find((s) => {
    const start = String(s?.start_date ?? "").slice(0, 10);
    const end = String(s?.end_date ?? "").slice(0, 10);
    return (
      start &&
      end &&
      iso >= start &&
      iso <= end &&
      seasonKey(s.name) !== "reguler"
    );
  });
  return hit ? seasonKey(hit.name) : "reguler";
};

const priceFor = (prices, season, dayType) =>
  prices.find(
    (p) => seasonKey(p.season) === season && p.day_type === dayType,
  ) ??
  prices.find((p) => seasonKey(p.season) === season) ??
  prices.find(
    (p) => seasonKey(p.season) === "reguler" && p.day_type === dayType,
  ) ??
  prices.find((p) => p.day_type === dayType) ??
  null;

export default function BookingAddonPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { get, post } = useFetch();
  const cancelBooking = useCancelBooking();

  const [draft] = useState(() => {
    if (location.state?.unit) {
      writeJson(DRAFT_KEY, location.state);
      writeJson(ADDONS_KEY, null);
      writeJson(CREATED_KEY, null);
      return location.state;
    }
    return readJson(DRAFT_KEY);
  });

  const [selectedAddons, setSelectedAddons] = useState(
    () => readJson(ADDONS_KEY) ?? {},
  );
  const [created, setCreated] = useState(() => readJson(CREATED_KEY));
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  // Input form sesuai payload request
  const [guestCount, setGuestCount] = useState(
    () => draft?.search?.guestCount || 1,
  );
  const [visitorCount, setVisitorCount] = useState(
    () => draft?.search?.overnightGuestCount || draft?.search?.guestCount || 1,
  );
  const [reasonId, setReasonId] = useState(
    () =>
      draft?.search?.purpose && draft.search.purpose !== "lainnya"
        ? String(draft.search.purpose)
        : "",
  );
  const [paymentType, setPaymentType] = useState("full");

  // State Voucher
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [checkingVoucher, setCheckingVoucher] = useState(false);
  const [voucherError, setVoucherError] = useState("");

  const unit = draft?.unit;
  const search = draft?.search;
  const locked = Boolean(created);
  const nights = countNights(search?.startDate, search?.endDate);

  // Ambil daftar keperluan (reasons)
  const { data: reasonItems = [] } = useVillaList("reasons", {
    query: "unpage=true",
  });

  const activeReasonId = reasonId || String(reasonItems?.[0]?.id ?? "");

  // Pengecekan kapasitas (munculkan alert peringatan, tapi tombol tetap bisa diklik)
  const maxCapacity = Number(unit?.max_capacity);
  const isOverCapacity =
    Number.isFinite(maxCapacity) &&
    maxCapacity > 0 &&
    (Number(guestCount) > maxCapacity || Number(visitorCount) > maxCapacity);

  useEffect(() => {
    writeJson(ADDONS_KEY, selectedAddons);
  }, [selectedAddons]);

  useEffect(() => {
    loadSnap().catch(() => {});
  }, []);

  const {
    data: addonData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["addons-checkout"],
    enabled: Boolean(draft),
    queryFn: async () => {
      const resp = await get("addons?unpage=true");
      if (!resp.status) throw new Error(errorText(resp.error));
      return resp.data;
    },
  });

  const { data: seasonData } = useQuery({
    queryKey: ["seasons-checkout"],
    enabled: Boolean(draft),
    retry: false,
    queryFn: async () => {
      const resp = await get("seasons?unpage=true");
      if (!resp.status) throw new Error(errorText(resp.error));
      return resp?.data?.data;
    },
  });

  const addons = useMemo(
    () =>
      [...toArray(addonData)].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
      ),
    [addonData],
  );

  const rent = useMemo(() => {
    if (!unit || !search) return { lines: [], total: 0, missing: 0 };
    const prices = Array.isArray(unit.prices) ? unit.prices : [];
    const groups = new Map();
    let missing = 0;

    // Hitung per malam (tanggal check-out tidak dihitung menginap)
    const stayNights = eachDay(search.startDate, search.endDate).slice(
      0,
      Math.max(0, nights),
    );

    for (const iso of stayNights) {
      const d = new Date(`${iso}T00:00:00`);
      const season = seasonFor(iso, seasonData);
      const p = priceFor(prices, season, dayTypeOf(d));
      if (!p) {
        missing += 1;
        continue;
      }
      const label = `${humanize(seasonKey(p.season))}${p.day_type ? ` · ${humanize(p.day_type)}` : ""}`;
      const g = groups.get(`${p.id}`) ?? {
        label,
        unit: Number(p.price),
        qty: 0,
      };
      g.qty += 1;
      groups.set(`${p.id}`, g);
    }
    const lines = [...groups.values()].map((g) => ({
      ...g,
      subtotal: g.unit * g.qty,
    }));
    return { lines, total: lines.reduce((s, l) => s + l.subtotal, 0), missing };
  }, [unit, search, seasonData, nights]);

  const changeQty = (id, delta) => {
    if (locked) return;
    setSelectedAddons((prev) => {
      const next = (prev[id] || 0) + delta;
      const updated = { ...prev };
      if (next <= 0) delete updated[id];
      else updated[id] = Math.min(next, 99);
      return updated;
    });
  };

  const chosenAddons = useMemo(
    () =>
      Object.entries(selectedAddons)
        .map(([id, quantity]) => {
          const addon = addons.find((a) => String(a.id) === String(id));
          return addon
            ? {
                ...addon,
                quantity,
                subtotal: Number(addon.price || 0) * quantity,
              }
            : null;
        })
        .filter(Boolean),
    [selectedAddons, addons],
  );

  const addonTotal = chosenAddons.reduce((s, a) => s + a.subtotal, 0);
  const subTotalBeforeDiscount = rent.total + addonTotal;

  // Hitung potongan dari hasil response vouchers/validate
  const voucherCalc = useMemo(() => {
    if (!appliedVoucher) return { discount: 0, ineligibleReason: "" };

    const minBooking = Number(appliedVoucher.min_booking_amount) || 0;
    if (minBooking > 0 && rent.total < minBooking) {
      return {
        discount: 0,
        ineligibleReason: `Minimal sewa villa ${formatRupiah(minBooking)} (tidak termasuk add-on).`,
      };
    }

    // Jika server langsung mengirim nominal diskon terhitung saat amount sama
    const directDiscount = Number(
      appliedVoucher.discount_amount ?? appliedVoucher.discount ?? NaN,
    );
    if (
      Number.isFinite(directDiscount) &&
      directDiscount >= 0 &&
      Number(appliedVoucher.validated_amount) === Number(rent.total)
    ) {
      return {
        discount: Math.min(directDiscount, rent.total),
        ineligibleReason: "",
      };
    }

    const val = Number(appliedVoucher.discount_value) || 0;
    let discount = 0;

    if (appliedVoucher.discount_type === "percent") {
      discount = Math.round((rent.total * val) / 100);
      const maxDisc = Number(appliedVoucher.max_discount) || 0;
      if (maxDisc > 0 && discount > maxDisc) {
        discount = maxDisc;
      }
    } else if (val > 0) {
      discount = val;
    } else if (Number.isFinite(directDiscount) && directDiscount > 0) {
      discount = directDiscount;
    }

    discount = Math.min(discount, rent.total);
    return { discount, ineligibleReason: "" };
  }, [appliedVoucher, rent.total]);

  // Total keseluruhan setelah potongan voucher
  const grandTotal = Math.max(0, subTotalBeforeDiscount - voucherCalc.discount);

  // Kalkulasi Deposit 10% dari harga total jika paymentType === "deposit"
  const isDeposit = paymentType === "deposit";
  const depositAmount = isDeposit ? Math.round(grandTotal * 0.1) : grandTotal;
  const remainingAmount = isDeposit ? Math.max(0, grandTotal - depositAmount) : 0;

  // Validasi voucher via POST vouchers/validate
  const handleCheckVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) {
      setVoucherError("Masukkan kode voucher terlebih dahulu.");
      return;
    }

    setCheckingVoucher(true);
    setVoucherError("");

    try {
      const resp = await post("vouchers/validate", {
        amount: Number(rent.total),
        code,
      });

      if (!resp.status) {
        setAppliedVoucher(null);
        setVoucherError(
          errorText(resp.error) || "Kode voucher tidak valid atau tidak dapat digunakan.",
        );
        return;
      }

      const body = resp.data?.data ?? resp.data ?? {};
      const voucherObj = body.voucher ?? body;

      if (body.valid === false || voucherObj.valid === false) {
        setAppliedVoucher(null);
        setVoucherError(
          body.message || voucherObj.message || "Kode voucher tidak valid.",
        );
        return;
      }

      const normalizedVoucher = {
        ...voucherObj,
        code: voucherObj.code ?? body.code ?? code,
        discount_amount:
          body.discount_amount ??
          body.discount ??
          voucherObj.discount_amount ??
          voucherObj.discount,
        validated_amount: Number(rent.total),
      };

      setAppliedVoucher(normalizedVoucher);
      setVoucherInput(normalizedVoucher.code);
      toast.success(`Voucher ${normalizedVoucher.code} berhasil diterapkan!`);
    } catch (err) {
      setAppliedVoucher(null);
      setVoucherError(errorText(err) || "Gagal memvalidasi kode voucher.");
    } finally {
      setCheckingVoucher(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError("");
  };

  const clearAll = ({ keepCreated = false } = {}) => {
    writeJson(DRAFT_KEY, null);
    writeJson(ADDONS_KEY, null);
    if (!keepCreated) writeJson(CREATED_KEY, null);
  };

  const validate = () => {
    const rId = Number(activeReasonId);
    const guests = Number(guestCount);
    const visitors = Number(visitorCount);
    if (!unit?.id) return "Tipe villa tidak valid. Ulangi pencarian.";
    if (!search.startDate || !search.endDate || !(nights > 0))
      return "Tanggal menginap tidak valid.";
    if (!Number.isInteger(rId) || rId <= 0)
      return "Keperluan menginap wajib dipilih.";
    if (!Number.isInteger(guests) || guests < 1)
      return "Jumlah tamu minimal 1 orang.";
    if (!Number.isInteger(visitors) || visitors < 1)
      return "Jumlah pengunjung minimal 1 orang.";
    return null;
  };

  const handlePayWithSnap = async () => {
    const problem = validate();
    if (problem) {
      setPayError(problem);
      toast.error(problem);
      return;
    }

    try {
      setPayError("");
      setPaying(true);

      const payload = {
        check_in_date: search.startDate,
        check_out_date: search.endDate,
        guest_count: Number(guestCount),
        visitor_count: Number(visitorCount),
        reason_id: Number(activeReasonId),
        rental_option_id: Number(unit.id),
        payment_type: paymentType,
        booking_addons: chosenAddons.map((a) => ({
          addon_id: Number(a.id),
          quantity: Number(a.quantity),
        })),
      };

      if (appliedVoucher?.code && !voucherCalc.ineligibleReason) {
        payload.voucher_code = appliedVoucher.code;
      }

      const resp = await post(BOOKING_PATH, payload);

      setPaying(false);

      if (!resp.status) {
        const errorMsg =
          typeof resp.error === "string"
            ? resp.error
            : resp.message || "Pemesanan gagal diproses.";
        setPayError(errorMsg);
        toast.error(errorMsg);
        return;
      }

      const bookingData = resp.data?.data ?? resp.data;
      const snapToken =
        bookingData?.payments?.[0]?.snap_token || bookingData?.snap_token;

      if (!snapToken) {
        toast.error("Gagal mendapatkan token pembayaran dari server.");
        return;
      }

      setCreated(bookingData);
      writeJson(CREATED_KEY, bookingData);

      const snap = await loadSnap();
      const goTo = (path) =>
        navigate(path, { state: { booking: bookingData } });

      snap.pay(snapToken, {
        onSuccess: () => {
          toast.success("Pembayaran berhasil!");
          clearAll({ keepCreated: true });
          goTo("/booking/success");
        },
        onPending: () => {
          toast.info("Menunggu pembayaran selesai.");
          clearAll({ keepCreated: true });
          goTo("/booking/pending");
        },
        onError: () => {
          toast.error("Pembayaran gagal.");
          goTo("/booking/failed");
        },
        onClose: () => {
          toast.warning(
            "Pembayaran belum selesai. Pesanan tersimpan; Anda bisa melanjutkan atau membatalkannya.",
          );
        },
      });
    } catch (err) {
      setPaying(false);
      const message = errorText(err);
      setPayError(message);
      toast.error(message);
    }
  };

  const handleCancel = async () => {
    if (created?.id) {
      try {
        await cancelBooking.mutateAsync(created);
      } catch {
        return;
      }
    }
    clearAll();
    navigate("/booking");
  };

  if (!draft || !unit || !search) {
    return (
      <section className="va-paper va-state va-state--full">
        <h1 className="va-h2" style={{ fontSize: "2.4rem" }}>
          Data pemesanan tidak ditemukan
        </h1>
        <p className="va-text">Pilih tanggal dan tipe villa terlebih dahulu.</p>
        <Link to="/booking" className="va-btn" style={{ marginTop: "1rem" }}>
          <ArrowLeft size={16} /> Kembali ke booking
        </Link>
      </section>
    );
  }

  if (isLoading)
    return <SectionState tone="paper" full label="Memuat add-on…" />;
  if (isError)
    return (
      <SectionState
        tone="paper"
        full
        label="Add-on gagal dimuat"
        error={errorText(error)}
      />
    );

  const busy = paying || cancelBooking.isPending;

  return (
    <>
      <header className="va-ink va-page-hero">
        <div className="va-wrap">
          <Link
            to="/booking"
            className="va-link"
            style={{ marginBottom: "2rem" }}
          >
            <ArrowLeft size={16} /> Ubah pencarian
          </Link>
          <div className="va-page-hero__inner">
            <div>
              <span className="va-eyebrow">Langkah 2 dari 2</span>
              <h1 className="va-page-hero__title">
                Lengkapi Data, Add-on &amp; Pembayaran
              </h1>
            </div>
            <p className="va-lead">
              Isi detail tamu, keperluan menginap, pilih add-on, dan terapkan
              kode voucher jika tersedia.
            </p>
          </div>
        </div>
      </header>

      <section className="va-paper va-section">
        <div className="va-wrap va-co">
          {/* Kolom Kiri */}
          <div>
            {locked && (
              <div
                className="va-alert"
                role="status"
                style={{ marginBottom: "1.25rem" }}
              >
                <AlertCircle size={16} />
                <span>
                  Pesanan sudah dibuat dan menunggu pembayaran, jadi opsi
                  dikunci. Batalkan pesanan untuk mengubahnya.
                </span>
              </div>
            )}

            {/* Form Detail Tamu, Keperluan & Pembayaran */}
            <div
              className="va-paper"
              style={{
                padding: "1.25rem",
                marginBottom: "1.5rem",
                borderRadius: "12px",
                border: "1px solid rgba(0,0,0,0.08)",
              }}
            >
              <h3
                className="va-h3"
                style={{ fontSize: "1.1rem", marginBottom: "1rem" }}
              >
                Detail Tamu, Keperluan &amp; Pembayaran
              </h3>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "1rem",
                  marginBottom: "1rem",
                }}
              >
                <div className="va-field">
                  <label className="va-label" htmlFor="guest-count">
                    Jumlah Tamu Menginap
                  </label>
                  <input
                    id="guest-count"
                    type="number"
                    min="1"
                    max="100"
                    className="va-input"
                    value={guestCount}
                    disabled={locked}
                    onChange={(e) => setGuestCount(e.target.value)}
                  />
                </div>

                <div className="va-field">
                  <label className="va-label" htmlFor="visitor-count">
                    Total Pengunjung (Visitor)
                  </label>
                  <input
                    id="visitor-count"
                    type="number"
                    min="1"
                    max="100"
                    className="va-input"
                    value={visitorCount}
                    disabled={locked}
                    onChange={(e) => setVisitorCount(e.target.value)}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "1rem",
                }}
              >
                <div className="va-field">
                  <label className="va-label" htmlFor="reason-id">
                    Keperluan Menginap
                  </label>
                  <div className="va-select">
                    <select
                      id="reason-id"
                      className="va-input"
                      value={activeReasonId}
                      disabled={locked}
                      onChange={(e) => setReasonId(e.target.value)}
                    >
                      {reasonItems.map((r) => (
                        <option key={r.id} value={String(r.id)}>
                          {r.text}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={18} strokeWidth={1.5} />
                  </div>
                </div>

                <div className="va-field">
                  <label className="va-label" htmlFor="payment-type">
                    Jenis Pembayaran
                  </label>
                  <div className="va-select">
                    <select
                      id="payment-type"
                      className="va-input"
                      value={paymentType}
                      disabled={locked}
                      onChange={(e) => setPaymentType(e.target.value)}
                    >
                      <option value="full">Full Payment (Lunas 100%)</option>
                      <option value="deposit">Deposit (DP 10%)</option>
                    </select>
                    <ChevronDown size={18} strokeWidth={1.5} />
                  </div>
                </div>
              </div>

              {isOverCapacity && (
                <div
                  className="va-alert"
                  role="alert"
                  style={{ marginTop: "1rem" }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>
                    Perhatian: Jumlah tamu/pengunjung melebihi kapasitas normal
                    unit ({maxCapacity} orang). Tidak semua tamu akan
                    mendapatkan tempat tidur, namun Anda tetap dapat melanjutkan
                    pemesanan.
                  </span>
                </div>
              )}
            </div>

            {/* Daftar Add-on */}
            <div className="va-co__head">
              <h2 className="va-h3">Pilih add-on</h2>
              <span className="va-text">
                {Object.keys(selectedAddons).length} jenis dipilih
              </span>
            </div>

            {addons.length === 0 ? (
              <div className="va-empty">
                <strong>Belum ada add-on</strong>
                <p className="va-text">
                  Anda dapat langsung melanjutkan pembayaran.
                </p>
              </div>
            ) : (
              <div className="va-co__list">
                {addons.map((a) => {
                  const qty = selectedAddons[a.id] || 0;
                  return (
                    <div
                      key={a.id}
                      className="va-addon-card"
                      data-active={qty > 0}
                    >
                      <div className="va-addon-card__main">
                        {a.subtitle && (
                          <span className="va-label">{a.subtitle}</span>
                        )}
                        <h3 className="va-h3">{a.title}</h3>
                        {a.description && (
                          <p className="va-text">{a.description}</p>
                        )}
                        {Array.isArray(a.lists) && a.lists.length > 0 && (
                          <ul
                            className="va-checks"
                            style={{ marginTop: "0.25rem" }}
                          >
                            {a.lists.map((l) => (
                              <li key={l.id}>
                                <Check size={16} strokeWidth={2} />
                                {l.text}
                              </li>
                            ))}
                          </ul>
                        )}
                        <div style={{ marginTop: "0.5rem" }}>
                          <span className="va-price">
                            {formatRupiah(a.price)}
                          </span>
                          <span className="va-price-note">per item</span>
                        </div>
                      </div>

                      <div className="va-qty">
                        <button
                          type="button"
                          onClick={() => changeQty(a.id, -1)}
                          disabled={locked || qty === 0}
                          aria-label={`Kurangi ${a.title}`}
                        >
                          <Minus size={16} />
                        </button>
                        <span aria-live="polite">{qty}</span>
                        <button
                          type="button"
                          onClick={() => changeQty(a.id, 1)}
                          disabled={locked}
                          aria-label={`Tambah ${a.title}`}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Ringkasan Pesanan & Voucher */}
          <aside className="va-co__summary" aria-label="Ringkasan pesanan">
            <h2 className="va-h3">Ringkasan pesanan</h2>

            <dl className="va-sum">
              <div>
                <dt>Tipe sewa</dt>
                <dd>{unit.title}</dd>
              </div>
              <div>
                <dt>Check-in</dt>
                <dd>{formatDate(search.startDate)}</dd>
              </div>
              <div>
                <dt>Check-out</dt>
                <dd>{formatDate(search.endDate)}</dd>
              </div>
              <div>
                <dt>Durasi</dt>
                <dd>{stayLabel(nights)}</dd>
              </div>
              <div>
                <dt>Tamu / Pengunjung</dt>
                <dd>
                  {guestCount} tamu · {visitorCount} pengunjung
                </dd>
              </div>
              <div>
                <dt>Tipe bayar</dt>
                <dd style={{ textTransform: "capitalize" }}>
                  {isDeposit ? "Deposit (DP 10%)" : "Full Payment"}
                </dd>
              </div>
            </dl>

            {/* Input & Cek Kode Voucher */}
            <div className="va-sum__block">
              <label className="va-label" htmlFor="voucher-code">
                Kode Voucher
              </label>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  marginTop: "0.4rem",
                }}
              >
                <input
                  id="voucher-code"
                  type="text"
                  className="va-input"
                  placeholder="cth. TESVOUCHER2"
                  value={voucherInput}
                  disabled={locked || checkingVoucher || Boolean(appliedVoucher)}
                  onChange={(e) => {
                    setVoucherInput(e.target.value.toUpperCase());
                    setVoucherError("");
                  }}
                />
                {appliedVoucher ? (
                  <button
                    type="button"
                    className="va-btn va-btn--ghost"
                    disabled={locked}
                    onClick={handleRemoveVoucher}
                    title="Hapus voucher"
                    style={{ flexShrink: 0 }}
                  >
                    <X size={16} /> Hapus
                  </button>
                ) : (
                  <button
                    type="button"
                    className="va-btn va-btn--ghost"
                    disabled={locked || checkingVoucher || !voucherInput.trim()}
                    onClick={handleCheckVoucher}
                    style={{ flexShrink: 0 }}
                  >
                    {checkingVoucher ? (
                      <Loader2 size={16} className="va-spin" />
                    ) : (
                      "Cek Voucher"
                    )}
                  </button>
                )}
              </div>

              {voucherError && (
                <p
                  className="va-error"
                  style={{ marginTop: "0.4rem", fontSize: "0.82rem" }}
                >
                  {voucherError}
                </p>
              )}

              {appliedVoucher && (
                <div
                  style={{
                    marginTop: "0.5rem",
                    padding: "0.5rem 0.75rem",
                    borderRadius: "8px",
                    background: "rgba(22, 163, 74, 0.1)",
                    color: "#15803d",
                    fontSize: "0.82rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                  <span>
                    Voucher <strong>{appliedVoucher.code}</strong> tersedia
                    {appliedVoucher.discount_type === "percent"
                      ? ` (Diskon ${appliedVoucher.discount_value}%)`
                      : appliedVoucher.discount_value
                        ? ` (Potongan ${formatRupiah(appliedVoucher.discount_value)})`
                        : voucherCalc.discount > 0
                          ? ` (Potongan ${formatRupiah(voucherCalc.discount)})`
                          : ""}
                  </span>
                </div>
              )}

              {voucherCalc.ineligibleReason && (
                <p
                  className="va-error"
                  style={{ marginTop: "0.4rem", fontSize: "0.82rem" }}
                >
                  {voucherCalc.ineligibleReason}
                </p>
              )}
            </div>

            <div className="va-sum__block">
              <span className="va-label">Rincian harga</span>
              <dl className="va-sum">
                {rent.lines.map((l) => (
                  <div key={l.label}>
                    <dt>
                      Sewa · {l.label}
                      <small>
                        {l.qty} malam × {formatRupiah(l.unit)}
                      </small>
                    </dt>
                    <dd>{formatRupiah(l.subtotal)}</dd>
                  </div>
                ))}
                {chosenAddons.map((a) => (
                  <div key={a.id}>
                    <dt>
                      Add-on · {a.title}
                      <small>
                        {a.quantity} × {formatRupiah(a.price)}
                      </small>
                    </dt>
                    <dd>{formatRupiah(a.subtotal)}</dd>
                  </div>
                ))}
                {appliedVoucher && voucherCalc.discount > 0 && (
                  <div style={{ color: "#15803d" }}>
                    <dt style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                      <Tag size={14} /> Diskon ({appliedVoucher.code})
                    </dt>
                    <dd>- {formatRupiah(voucherCalc.discount)}</dd>
                  </div>
                )}
                {isDeposit && (
                  <>
                    <div
                      style={{
                        borderTop: "1px dashed rgba(0,0,0,0.12)",
                        paddingTop: "0.5rem",
                        marginTop: "0.25rem",
                      }}
                    >
                      <dt>Total Keseluruhan</dt>
                      <dd>
                        <strong>{formatRupiah(grandTotal)}</strong>
                      </dd>
                    </div>
                    <div>
                      <dt className="va-muted">Sisa Pelunasan (90%)</dt>
                      <dd className="va-muted">
                        {formatRupiah(remainingAmount)}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              <p className="va-note" style={{ margin: 0 }}>
                Tarif dihitung per malam (tanggal check-out tidak dihitung).
              </p>
            </div>

            {rent.missing > 0 && (
              <div className="va-alert" role="alert">
                <AlertCircle size={16} />
                <span>
                  Harga untuk {rent.missing} malam belum diatur. Hubungi admin
                  sebelum membayar.
                </span>
              </div>
            )}
            {payError && (
              <div className="va-alert" role="alert">
                <AlertCircle size={16} />
                <span>{payError}</span>
              </div>
            )}

            <div className="va-sum__total">
              <span>{isDeposit ? "Bayar Deposit (10%)" : "Total"}</span>
              <div style={{ textAlign: "right" }}>
                {!isDeposit && voucherCalc.discount > 0 && (
                  <div
                    className="va-muted"
                    style={{
                      fontSize: "0.85rem",
                      textDecoration: "line-through",
                    }}
                  >
                    {formatRupiah(subTotalBeforeDiscount)}
                  </div>
                )}
                {isDeposit && (
                  <div
                    className="va-muted"
                    style={{ fontSize: "0.8rem" }}
                  >
                    10% dari {formatRupiah(grandTotal)}
                  </div>
                )}
                <strong className="va-price">
                  {formatRupiah(depositAmount)}
                </strong>
              </div>
            </div>
            <p className="va-note" style={{ margin: 0 }}>
              Total akhir dihitung ulang oleh server saat pesanan dibuat.
            </p>

            <div className="va-co__actions">
              <button
                type="button"
                className="va-btn va-btn--block"
                style={{ padding: "1.05rem" }}
                disabled={busy || rent.missing > 0 || rent.total <= 0}
                onClick={handlePayWithSnap}
              >
                {paying ? (
                  <>
                    <Loader2 size={16} className="va-spin" /> Memproses…
                  </>
                ) : created ? (
                  "Lanjutkan pembayaran"
                ) : isDeposit ? (
                  `Bayar Deposit (${formatRupiah(depositAmount)})`
                ) : (
                  "Bayar sekarang"
                )}
              </button>
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--block"
                disabled={busy}
                onClick={handleCancel}
              >
                {cancelBooking.isPending
                  ? "Membatalkan…"
                  : created
                    ? "Batalkan pesanan"
                    : "Batal"}
              </button>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}