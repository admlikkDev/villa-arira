import { useState, useMemo } from "react";
import { Check, ChevronDown, ChevronUp, Search } from "lucide-react";
import { useVillaListWithLists, formatRupiah } from "../hooks/Usevillaquery";
import SectionState from "./SectionState";
import "../assets/styles/villa.css";

const INITIAL_LIMIT = 5;

export default function AddOnVilla() {
  const {
    data: addons = [],
    isLoading,
    isError,
    error,
  } = useVillaListWithLists("addons");

  const [expanded, setExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const hasMoreThanLimit = addons.length > INITIAL_LIMIT;

  const filteredAddons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return addons;
    return addons.filter((item) => {
      const title = item?.title || "";
      const subtitle = item?.subtitle || "";
      const desc = item?.description || "";
      return (
        title.toLowerCase().includes(q) ||
        subtitle.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q)
      );
    });
  }, [addons, searchQuery]);

  const visibleAddons = useMemo(() => {
    if (searchQuery.trim() || expanded) return filteredAddons;
    return filteredAddons.slice(0, INITIAL_LIMIT);
  }, [filteredAddons, expanded, searchQuery]);

  const hiddenCount = Math.max(0, filteredAddons.length - INITIAL_LIMIT);

  if (isLoading) return <SectionState tone="paper" label="Memuat add-on…" />;
  if (isError)
    return (
      <SectionState
        tone="paper"
        label="Add-on gagal dimuat"
        error={error.message}
      />
    );
  if (addons.length === 0) return null;

  const handleToggle = () => {
    if (expanded) {
      setExpanded(false);
      setSearchQuery("");
      document
        .getElementById("add-on")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      setExpanded(true);
    }
  };

  return (
    <section id="add-on" className="va-paper va-section">
      <div className="va-wrap">
        <div
          className="va-head"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: "1.25rem",
          }}
        >
          <div>
            <h2 className="va-h2">Add-on &amp; fasilitas ekstra</h2>
            <p className="va-lead">
              Lengkapi kunjungan Anda di Villa Arira dengan layanan tambahan
              sesuai kebutuhan. Semuanya opsional.
            </p>
          </div>

          {/* Search bar muncul otomatis saat daftar dibuka penuh dan item > 5 */}
          {hasMoreThanLimit && expanded && (
            <div style={{ position: "relative", minWidth: "240px" }}>
              <input
                type="text"
                className="va-input"
                placeholder="Cari layanan add-on..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari layanan add-on"
              />
              <Search
                size={16}
                style={{
                  position: "absolute",
                  right: "0.85rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  opacity: 0.45,
                  pointerEvents: "none",
                }}
              />
            </div>
          )}
        </div>

        {visibleAddons.length === 0 ? (
          <div className="va-empty">
            <strong>Add-on tidak ditemukan</strong>
            <p className="va-text">
              Tidak ada layanan tambahan yang cocok dengan kata kunci &ldquo;
              {searchQuery}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="va-addons">
            {visibleAddons.map((item, index) => (
              <article key={item.id ?? index} className="va-addon">
                <div>
                  <h3 className="va-h3">{item.title}</h3>
                  {item.subtitle && (
                    <p
                      className="va-muted"
                      style={{ margin: "0.4rem 0 0", fontSize: "0.88rem" }}
                    >
                      {item.subtitle}
                    </p>
                  )}
                </div>

                <div style={{ display: "grid", gap: "1.25rem" }}>
                  {item.description && (
                    <p className="va-text">{item.description}</p>
                  )}
                  {Array.isArray(item.lists) && item.lists.length > 0 && (
                    <ul className="va-checks">
                      {item.lists.map((f, i) => (
                        <li key={f.id ?? i}>
                          <Check size={16} strokeWidth={2} />
                          {f.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="va-addon__side">
                  <div>
                    <span className="va-price">
                      {formatRupiah(item.price)}
                    </span>
                    {item.unit && (
                      <span className="va-price-note">{item.unit}</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Tombol Expand / Collapse jika total add-on > 5 */}
        {hasMoreThanLimit && !searchQuery.trim() && (
          <div
            style={{
              marginTop: "2rem",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.6rem",
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost"
              onClick={handleToggle}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  <ChevronUp size={16} /> Tampilkan lebih sedikit
                </>
              ) : (
                <>
                  <ChevronDown size={16} /> Lihat semua add-on (+{hiddenCount}{" "}
                  lainnya)
                </>
              )}
            </button>
            <span className="va-muted" style={{ fontSize: "0.8rem" }}>
              Menampilkan {visibleAddons.length} dari {addons.length} layanan
              tambahan
            </span>
          </div>
        )}
      </div>
    </section>
  );
}