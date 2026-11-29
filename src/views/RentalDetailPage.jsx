import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Sparkles,
  Users,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import { formatRupiah, formatCapacity } from "../hooks/Usevillaquery";
import { errorText } from "../hooks/useBooking";
import SectionState from "../components/SectionState";
import "../assets/styles/villa.css";

const FALLBACK_IMAGE = "/images/15 (1).jpg";

const humanize = (s) =>
  String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

export default function TipeVillaDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { get } = useFetch();

  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["rental-option-detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const resp = await get(`rental-options/${id}`);
      if (!resp.status) {
        throw new Error(errorText(resp.error) || "Gagal memuat detail tipe villa.");
      }
      return resp.data?.data ?? resp.data;
    },
  });

  if (isLoading) {
    return <SectionState tone="paper" full label="Memuat detail tipe villa…" />;
  }

  if (isError || !rawData) {
    return (
      <section className="va-paper va-state va-state--full">
        <div className="va-alert" role="alert" style={{ maxWidth: "480px" }}>
          <AlertCircle size={18} />
          <span>{error?.message || "Data tipe villa tidak ditemukan."}</span>
        </div>
        <Link to="/" className="va-btn" style={{ marginTop: "1rem" }}>
          <ArrowLeft size={16} /> Kembali ke beranda
        </Link>
      </section>
    );
  }

  // Mendukung struktur flat maupun nested rental_option
  const unit = rawData?.rental_option ? { ...rawData, ...rawData.rental_option } : rawData;
  const prices = Array.isArray(unit?.prices) ? unit.prices : [];
  const facilities = Array.isArray(unit?.facilities)
    ? unit.facilities
    : Array.isArray(unit?.features)
      ? unit.features
      : Array.isArray(unit?.lists)
        ? unit.lists
        : [];
  const gallery = Array.isArray(unit?.images) && unit.images.length > 0
    ? unit.images.map((img) => (typeof img === "string" ? img : img?.url || img?.image)).filter(Boolean)
    : [];

  const numericPrices = prices
    .map((p) => Number(p?.price))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minPrice =
    numericPrices.length > 0
      ? Math.min(...numericPrices)
      : Number(unit?.weekday_price) > 0
        ? Number(unit.weekday_price)
        : null;

  const mainImage = unit?.image || gallery[0] || FALLBACK_IMAGE;

  return (
    <main className="va-paper">
      {/* Hero Header */}
      <header className="va-ink va-page-hero">
        <div className="va-wrap">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="va-link"
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              marginBottom: "1.75rem",
            }}
          >
            <ArrowLeft size={16} /> Kembali
          </button>

          <div className="va-page-hero__inner">
            <div>
              <span className="va-eyebrow">Pilihan Tipe Sewa</span>
              <h1 className="va-page-hero__title">{unit?.title}</h1>
            </div>
            <p className="va-lead">
              Kapasitas {formatCapacity(unit?.max_capacity)} · Cisarua, Lembang
            </p>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <section className="va-section">
        <div
          className="va-wrap"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
            gap: "2rem",
            alignItems: "start",
          }}
        >
          {/* Kolom Kiri: Foto & Deskripsi */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <div
              style={{
                borderRadius: "16px",
                overflow: "hidden",
                border: "1px solid rgba(0,0,0,0.08)",
                aspectRatio: "16 / 10",
                background: "rgba(0,0,0,0.04)",
              }}
            >
              <img
                src={mainImage}
                alt={unit?.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
            </div>

            {gallery.length > 1 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
                  gap: "0.75rem",
                }}
              >
                {gallery.map((src, idx) => (
                  <div
                    key={idx}
                    style={{
                      borderRadius: "10px",
                      overflow: "hidden",
                      aspectRatio: "4 / 3",
                      border: "1px solid rgba(0,0,0,0.08)",
                    }}
                  >
                    <img
                      src={src}
                      alt={`${unit?.title} ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                ))}
              </div>
            )}

            <div>
              <h2 className="va-h3" style={{ marginBottom: "0.75rem" }}>
                Tentang Tipe Sewa Ini
              </h2>
              <p
                className="va-text"
                style={{ whiteSpace: "pre-line", lineHeight: 1.7 }}
              >
                {unit?.description || "Tidak ada deskripsi tambahan untuk unit ini."}
              </p>
            </div>

          </div>

          {/* Kolom Kanan: Kartu Ringkasan Tarif & CTA Booking */}
          <aside
            style={{
              padding: "1.5rem",
              borderRadius: "16px",
              border: "1px solid rgba(0,0,0,0.09)",
              background: "rgba(0,0,0,0.02)",
              display: "flex",
              flexDirection: "column",
              gap: "1.25rem",
            }}
          >
            <div>
              <span className="va-label">Tarif Menginap</span>
              {minPrice !== null ? (
                <div style={{ marginTop: "0.35rem" }}>
                  <span className="va-price" style={{ fontSize: "1.9rem" }}>
                    {formatRupiah(minPrice)}
                  </span>
                  <span className="va-price-note"> mulai dari / malam</span>
                </div>
              ) : (
                <p className="va-muted" style={{ marginTop: "0.35rem" }}>
                  Harga belum diatur
                </p>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.6rem",
                padding: "0.75rem 0.9rem",
                borderRadius: "10px",
                background: "rgba(0,0,0,0.03)",
                fontSize: "0.9rem",
              }}
            >
              <Users size={18} strokeWidth={1.6} />
              <span>
                Kapasitas maksimal:{" "}
                <strong>{formatCapacity(unit?.max_capacity)}</strong>
              </span>
            </div>

            {/* Daftar Rincian Harga per Musim / Hari */}
            {prices.length > 0 && (
              <div>
                <span
                  className="va-label"
                  style={{ display: "block", marginBottom: "0.6rem" }}
                >
                  Rincian Tarif Per Malam
                </span>
                <ul
                  className="va-checks"
                  style={{
                    fontSize: "0.88rem",
                    gap: "0.55rem",
                    padding: "0.9rem 1rem",
                    borderRadius: "10px",
                    border: "1px solid rgba(0,0,0,0.07)",
                    background: "var(--paper, #fff)",
                  }}
                >
                  {prices.map((p, idx) => (
                    <li
                      key={p?.id ?? idx}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span className="va-muted">
                        {humanize(p?.season || "Reguler")}
                        {p?.day_type ? ` · ${humanize(p.day_type)}` : ""}
                      </span>
                      <strong>{formatRupiah(p?.price)}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="va-note" style={{ margin: 0 }}>
              Tarif dapat berbeda pada akhir pekan (weekend), libur panjang
              (long weekend), maupun high season.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <Link
                to="/booking/#cek-jadwal"
                className="va-btn va-btn--block"
                style={{ padding: "1rem", justifyContent: "center" }}
              >
                <Calendar size={17} /> Cek Jadwal &amp; Pesan
              </Link>
              <Link
                to="/booking/#pilihan-sewa"
                className="va-btn va-btn--ghost va-btn--block"
                style={{ justifyContent: "center" }}
              >
                <Sparkles size={16} /> Lihat Pilihan Villa Lain
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}