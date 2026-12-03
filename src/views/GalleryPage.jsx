import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
  AlertCircle,
  X,
  ArrowUpRight,
  Images,
  Image as ImageIcon,
  Film,
  Layers,
  Play,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import Pagination from "../components/Pagination";
import "../assets/styles/villa.css";

const PAGE_SIZE = 9;
const VIDEO_TYPE = "booking";

const extractItems = (raw) => {
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw)) return raw;
  return [];
};

const isGeneralPhoto = (item) =>
  String(item?.type || "").toLowerCase() !== "wedding";

const isReadyBookingVideo = (item) => {
  const st = String(item?.status || "ready").toLowerCase();
  const tp = String(item?.type || VIDEO_TYPE).toLowerCase();
  return st === "ready" && Boolean(item?.video) && tp !== "wedding";
};

export default function GalleryPage() {
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'photo' | 'video'
  const [page, setPage] = useState(1);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const { get } = useFetch();

  // Fetch data sesuai tab aktif
  const { data, isLoading, isFetching, isError, error } = useQuery({
    queryKey: ["public-gallery-page", activeTab, page, PAGE_SIZE],
    queryFn: async () => {
      // TAB FOTO: Paginasi langsung dari endpoint galleries
      if (activeTab === "photo") {
        const params = new URLSearchParams({
          page: String(page),
          size: String(PAGE_SIZE),
        });
        const resp = await get(`galleries?${params.toString()}`);
        if (!resp.status) {
          throw new Error(
            typeof resp.error === "string"
              ? resp.error
              : resp.error?.message || "Gagal memuat foto galeri.",
          );
        }
        const body = resp.data ?? {};
        const items = extractItems(body)
          .filter(isGeneralPhoto)
          .map((item) => ({
            ...item,
            _mediaKind: "photo",
            _mediaUrl: item.image,
          }));
        const totalPages =
          body.pagination?.total_pages ||
          Math.max(
            1,
            Math.ceil((body.pagination?.total_items || items.length) / PAGE_SIZE),
          );
        return { items, totalPages };
      }

      // TAB VIDEO: Paginasi langsung dari endpoint video-galleries?type=booking
      if (activeTab === "video") {
        const params = new URLSearchParams({
          page: String(page),
          size: String(PAGE_SIZE),
          type: VIDEO_TYPE,
        });
        const resp = await get(`video-galleries?${params.toString()}`);
        if (!resp.status) {
          throw new Error(
            typeof resp.error === "string"
              ? resp.error
              : resp.error?.message || "Gagal memuat video galeri.",
          );
        }
        const body = resp.data ?? {};
        const items = extractItems(body)
          .filter(isReadyBookingVideo)
          .map((item) => ({
            ...item,
            _mediaKind: "video",
            _mediaUrl: item.video,
          }));
        const totalPages =
          body.pagination?.total_pages ||
          Math.max(
            1,
            Math.ceil((body.pagination?.total_items || items.length) / PAGE_SIZE),
          );
        return { items, totalPages };
      }

      // TAB SEMUA: Gabungkan foto & video (unpage=true) lalu paginasi per PAGE_SIZE
      const [photoResp, videoResp] = await Promise.all([
        get("galleries?unpage=true"),
        get(`video-galleries?type=${VIDEO_TYPE}&unpage=true`),
      ]);

      if (!photoResp.status && !videoResp.status) {
        throw new Error(
          typeof photoResp.error === "string"
            ? photoResp.error
            : "Gagal memuat galeri Villa Arira.",
        );
      }

      const photos = photoResp.status
        ? extractItems(photoResp.data)
            .filter(isGeneralPhoto)
            .map((item) => ({
              ...item,
              _key: `photo-${item.id}`,
              _mediaKind: "photo",
              _mediaUrl: item.image,
            }))
        : [];

      const videos = videoResp.status
        ? extractItems(videoResp.data)
            .filter(isReadyBookingVideo)
            .map((item) => ({
              ...item,
              _key: `video-${item.id}`,
              _mediaKind: "video",
              _mediaUrl: item.video,
            }))
        : [];

      const merged = [...photos, ...videos].sort(
        (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
      );

      const totalPages = Math.max(1, Math.ceil(merged.length / PAGE_SIZE));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * PAGE_SIZE;

      return {
        items: merged.slice(start, start + PAGE_SIZE),
        totalPages,
      };
    },
    keepPreviousData: true,
  });

  // Tutup lightbox dengan tombol Escape
  useEffect(() => {
    if (!selectedMedia) return;
    const onKey = (e) => e.key === "Escape" && setSelectedMedia(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedMedia]);

  const handleTabChange = (nextTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setPage(1);
  };

  const galleryItems = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;
  const isVideoItem = (item) =>
    item?._mediaKind === "video" || Boolean(item?.video && !item?.image);

  return (
    <div style={{ overflowX: "hidden", width: "100%" }}>
      {/* Hero */}
      <header className="va-ink va-page-hero">
        <div className="va-wrap va-page-hero__inner">
          <div>
            <span className="va-eyebrow">Eksplorasi keindahan properti</span>
            <h1 className="va-page-hero__title">Galeri Villa Arira</h1>
          </div>
          <p className="va-lead">
            Potret hunian kayu, fasilitas, dan suasana pegunungan Cisarua yang
            menenangkan.
          </p>
        </div>
      </header>

      {/* Grid & Tab */}
      <section className="va-paper va-section">
        <div className="va-wrap" style={{ maxWidth: "100%", boxSizing: "border-box" }}>
          {/* Tab Switcher: Semua, Foto, Video */}
          <div
            className="va-tabs"
            role="tablist"
            aria-label="Filter kategori galeri"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.45rem",
              marginBottom: "1.75rem",
              maxWidth: "100%",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "all"}
              className="va-tab"
              onClick={() => handleTabChange("all")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <Layers size={15} /> Semua
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "photo"}
              className="va-tab"
              onClick={() => handleTabChange("photo")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <ImageIcon size={15} /> Foto
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "video"}
              className="va-tab"
              onClick={() => handleTabChange("video")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <Film size={15} /> Video
            </button>
          </div>

          {isLoading ? (
            <div className="va-state" style={{ minHeight: "40vh" }}>
              <Loader2 className="va-spin" size={28} strokeWidth={1.5} />
              <p className="va-text">Memuat galeri Villa Arira...</p>
            </div>
          ) : isError ? (
            <div className="va-alert" role="alert">
              <AlertCircle size={16} />
              <span>Gagal memuat data galeri: {error.message}</span>
            </div>
          ) : galleryItems.length === 0 ? (
            <div className="va-empty">
              <Images size={28} strokeWidth={1.5} />
              <strong>
                {activeTab === "video"
                  ? "Belum ada video"
                  : activeTab === "photo"
                    ? "Belum ada foto"
                    : "Belum ada galeri"}
              </strong>
              <span className="va-text">Galeri akan segera diperbarui.</span>
            </div>
          ) : (
            <>
              <div
                className="va-cells va-cells--3"
                style={{
                  width: "100%",
                  maxWidth: "100%",
                  opacity: isFetching ? 0.7 : 1,
                  transition: "opacity 0.15s ease",
                }}
              >
                {galleryItems.map((item) => {
                  const isVid = isVideoItem(item);
                  const mediaSrc = item._mediaUrl || (isVid ? item.video : item.image);

                  return (
                    <button
                      key={item._key || `${isVid ? "v" : "p"}-${item.id}`}
                      type="button"
                      className="va-gal"
                      onClick={() => setSelectedMedia(item)}
                      style={{
                        width: "100%",
                        minWidth: 0,
                        maxWidth: "100%",
                        textAlign: "left",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        className="va-gal__img"
                        style={{
                          position: "relative",
                          width: "100%",
                          aspectRatio: "16 / 10",
                          overflow: "hidden",
                          background: "#111",
                        }}
                      >
                        {isVid ? (
                          <>
                            <video
                              src={mediaSrc}
                              muted
                              playsInline
                              preload="metadata"
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                              }}
                            />
                            <span
                              style={{
                                position: "absolute",
                                inset: 0,
                                display: "grid",
                                placeItems: "center",
                                background: "rgba(0, 0, 0, 0.28)",
                                pointerEvents: "none",
                              }}
                            >
                              <span
                                style={{
                                  width: "44px",
                                  height: "44px",
                                  borderRadius: "999px",
                                  background: "rgba(255, 255, 255, 0.92)",
                                  color: "#111",
                                  display: "grid",
                                  placeItems: "center",
                                }}
                              >
                                <Play size={18} fill="currentColor" />
                              </span>
                            </span>
                            <span
                              style={{
                                position: "absolute",
                                top: "0.65rem",
                                left: "0.65rem",
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                letterSpacing: "0.04em",
                                textTransform: "uppercase",
                                padding: "0.2rem 0.5rem",
                                background: "rgba(0, 0, 0, 0.72)",
                                color: "#fff",
                              }}
                            >
                              Video
                            </span>
                          </>
                        ) : (
                          <img
                            src={mediaSrc}
                            alt={item.title}
                            loading="lazy"
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                        )}
                      </div>

                      <div
                        className="va-gal__body"
                        style={{
                          minWidth: 0,
                          overflowWrap: "break-word",
                          wordBreak: "break-word",
                        }}
                      >
                        <h3 className="va-h3">{item.title}</h3>
                        <p className="va-text va-clamp-2">{item.description}</p>
                        <span className="va-gal__more">
                          {isVid ? "Putar video" : "Lihat detail"}{" "}
                          <ArrowUpRight size={16} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div
                  style={{
                    marginTop: "2rem",
                    display: "flex",
                    justifyContent: "center",
                    flexWrap: "wrap",
                    maxWidth: "100%",
                  }}
                >
                  <Pagination
                    page={page}
                    totalPages={totalPages}
                    onChange={(newPage) => {
                      setPage(newPage);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Lightbox */}
      {selectedMedia && (
        <div
          className="va-lightbox"
          onClick={() => setSelectedMedia(null)}
          style={{ padding: "1rem", boxSizing: "border-box" }}
        >
          <div
            className="va-pop va-lightbox__panel"
            role="dialog"
            aria-modal="true"
            aria-label={selectedMedia.title}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "860px",
              maxHeight: "90vh",
              overflowY: "auto",
              boxSizing: "border-box",
            }}
          >
            <button
              type="button"
              className="va-icon-btn va-lightbox__close"
              onClick={() => setSelectedMedia(null)}
              aria-label="Tutup"
            >
              <X size={18} strokeWidth={1.5} />
            </button>

            <div
              className="va-lightbox__media"
              style={{ width: "100%", overflow: "hidden", background: "#000" }}
            >
              {isVideoItem(selectedMedia) ? (
                <video
                  src={selectedMedia._mediaUrl || selectedMedia.video}
                  controls
                  autoPlay
                  playsInline
                  style={{
                    width: "100%",
                    maxHeight: "65vh",
                    display: "block",
                  }}
                />
              ) : (
                <img
                  src={selectedMedia._mediaUrl || selectedMedia.image}
                  alt={selectedMedia.title}
                  style={{
                    width: "100%",
                    maxHeight: "65vh",
                    objectFit: "contain",
                    display: "block",
                  }}
                />
              )}
            </div>

            <div
              className="va-lightbox__body"
              style={{
                overflowWrap: "break-word",
                wordBreak: "break-word",
              }}
            >
              <span className="va-label">
                {selectedMedia.category ||
                  (isVideoItem(selectedMedia) ? "Video Villa" : "Galeri Villa")}
              </span>
              <h2 className="va-h3">{selectedMedia.title}</h2>
              <p className="va-text">
                {selectedMedia.desc || selectedMedia.description}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}