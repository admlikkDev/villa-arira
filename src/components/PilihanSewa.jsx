import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useVillaList,
  formatRupiah,
  formatCapacity,
} from "../hooks/Usevillaquery";
import SectionState from "./SectionState";
import "../assets/styles/villa.css";

// Foto villa berdasarkan urutan (dipakai jika foto API kosong atau masih logo default)
const RENTAL_IMAGES = [
  "/images/15 (1).jpg",
  "/images/16.jpg",
  "/images/17.jpg",
];

// 3 kolom x 2 baris = 6 item per halaman
const ITEMS_PER_PAGE = 6;

// Ambil harga terendah dari array prices atau properti weekday_price
const getStartingPrice = (item) => {
  const prices = Array.isArray(item?.prices) ? item.prices : [];
  const numeric = prices
    .map((p) => Number(p?.price))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (numeric.length > 0) return Math.min(...numeric);
  if (
    Number.isFinite(Number(item?.weekday_price)) &&
    Number(item.weekday_price) > 0
  ) {
    return Number(item.weekday_price);
  }
  return null;
};

const byPrice = (a, b) => {
  const priceA = getStartingPrice(a) ?? Number.MAX_SAFE_INTEGER;
  const priceB = getStartingPrice(b) ?? Number.MAX_SAFE_INTEGER;
  return priceA - priceB;
};

// Cek apakah URL gambar dari API masih berupa placeholder/logo default
const resolveImage = (apiImage, index) => {
  const fallback = RENTAL_IMAGES[index % RENTAL_IMAGES.length];
  if (!apiImage || typeof apiImage !== "string") return fallback;
  const lower = apiImage.toLowerCase();
  if (lower.includes("logo") || lower.includes("default") || lower.includes("placeholder")) {
    return fallback;
  }
  return apiImage;
};

export default function PilihanSewa({ is_booking = false }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);

  const {
    data: options = [],
    isLoading,
    isError,
    error,
  } = useVillaList("rental-options", {
    query: "unpage=true",
    sort: byPrice,
  });

  const totalPages = Math.ceil(options.length / ITEMS_PER_PAGE);

  useEffect(() => {
    if (totalPages > 0 && page > totalPages) {
      setPage(1);
    }
  }, [page, totalPages]);

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    document
      .getElementById("pilihan-sewa")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (isLoading)
    return <SectionState tone="paper" label="Memuat pilihan sewa…" />;
  if (isError)
    return (
      <SectionState
        tone="paper"
        label="Pilihan sewa gagal dimuat"
        error={error?.message}
      />
    );
  if (options.length === 0) return null;

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedOptions = options.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE,
  );

  return (
    <section
      id="pilihan-sewa"
      className="va-paper va-section"
      style={{ paddingTop: "7rem" }}
    >
      <div className="va-wrap">
        <div className="va-head">
          <h2 className="va-h2">Pilihan sewa Villa Arira</h2>
          <p className="va-lead">
            Sesuaikan penginapan dengan jumlah rombongan dan kebutuhan kegiatan
            Anda di Cisarua, Lembang.
          </p>
        </div>

        {/* Grid 3 Kolom (Maksimal 2 Baris / 6 Item per Halaman) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
            gap: "1.75rem",
          }}
        >
          {paginatedOptions.map((item, idx) => {
            const globalIndex = startIndex + idx;
            const unit = item?.rental_option ?? item;
            const unitId = unit?.id ?? item?.id;
            const startingPrice = getStartingPrice(item);
            const imageSrc = resolveImage(unit?.image, globalIndex);

            return (
              <article
                key={unitId ?? unit?.title ?? globalIndex}
                className="va-rent"
                style={{
                  borderRadius: "16px",
                  overflow: "hidden",
                  border: "1px solid rgba(0, 0, 0, 0.09)",
                  backgroundColor: "rgba(0, 0, 0, 0.02)",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                <div
                  className="va-rent__img"
                  style={{
                    aspectRatio: "16 / 10",
                    overflow: "hidden",
                    backgroundColor: "rgba(0, 0, 0, 0.05)",
                  }}
                >
                  <img
                    src={imageSrc}
                    alt={unit?.title || "Tipe Villa Arira"}
                    draggable={false}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                </div>

                <div
                  className="va-rent__body"
                  style={{
                    padding: "1.35rem",
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    gap: "0.75rem",
                  }}
                >
                  <div>
                    <h3 className="va-h3" style={{ margin: 0 }}>
                      {unit?.title}
                    </h3>
                    <p
                      className="va-muted"
                      style={{
                        margin: "0.35rem 0 0",
                        fontSize: "0.88rem",
                        fontWeight: 600,
                      }}
                    >
                      Kapasitas {formatCapacity(unit?.max_capacity)}
                    </p>
                  </div>

                  <p
                    className="va-text va-clamp-3"
                    style={{ margin: 0, flex: 1 }}
                  >
                    {unit?.description}
                  </p>

                  <div style={{ paddingTop: "0.25rem" }}>
                    {startingPrice !== null ? (
                      <>
                        <span
                          className="va-price"
                          style={{ fontSize: "1.55rem" }}
                        >
                          {formatRupiah(startingPrice)}
                        </span>
                        <span
                          className="va-price-note"
                          style={{ display: "block", marginTop: "0.15rem" }}
                        >
                          mulai dari / malam
                        </span>
                      </>
                    ) : (
                      <span className="va-muted">Harga belum diatur</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="va-btn va-btn--ghost va-btn--block"
                    style={{ marginTop: "0.5rem" }}
                    onClick={() => {
                      if (is_booking) {
                        document
                          .getElementById("cek-jadwal")
                          ?.scrollIntoView({ behavior: "smooth" });
                      } else {
                        navigate(`/tipe-villa/${unitId}`);
                      }
                    }}
                  >
                    {is_booking ? "Cek Ketersediaan" : "Lihat detail"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Pagination (muncul otomatis jika lebih dari 2 baris / 6 item) */}
        {totalPages > 1 && (
          <nav
            aria-label="Navigasi halaman pilihan sewa"
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "0.5rem",
              marginTop: "2.5rem",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              disabled={page === 1}
              onClick={() => handlePageChange(page - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={16} /> Sebelumnya
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                className={
                  p === page
                    ? "va-btn va-btn--sm"
                    : "va-btn va-btn--ghost va-btn--sm"
                }
                aria-current={p === page ? "page" : undefined}
                onClick={() => handlePageChange(p)}
                style={{ minWidth: "2.4rem", justifyContent: "center" }}
              >
                {p}
              </button>
            ))}

            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              disabled={page === totalPages}
              onClick={() => handlePageChange(page + 1)}
              aria-label="Halaman berikutnya"
            >
              Selanjutnya <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}