import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  Search,
  Save,
  X,
  Image as ImageIcon,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useFetch from "../../../hooks/useFetch";
import Pagination from "../../../components/Pagination";
import "../../../assets/styles/villa.css";

const ENDPOINT = "facilities";
const LOGO_ENDPOINT = "logos?unpage=true";
const PAGE_SIZE = 8;

const extractError = (resp, fallback) => {
  if (resp?.message) return resp.message;
  if (typeof resp?.error === "string") return resp.error;
  if (typeof resp?.error?.general === "string") return resp.error.general;
  if (resp?.error && typeof resp.error === "object") {
    const first = Object.values(resp.error)
      .flat()
      .find((v) => typeof v === "string");
    if (first) return first;
  }
  return fallback;
};

export default function FacilityIndex() {
  const { get, post, put, destroy } = useFetch();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  // State modal tambah / edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [logoId, setLogoId] = useState("");
  const [sortOrder, setSortOrder] = useState(1);
  const [formError, setFormError] = useState("");

  // State modal konfirmasi hapus
  const [deleteTarget, setDeleteTarget] = useState(null);

  // 1. Fetch daftar fasilitas (dengan pagination)
  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-facilities", page, PAGE_SIZE],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(PAGE_SIZE),
        sort: "asc",
      });
      const resp = await get(`${ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal memuat daftar fasilitas"));
      }
      return resp.data;
    },
    staleTime: 30 * 1000,
  });

  // 2. Fetch daftar logo untuk pilihan visual di form
  const { data: rawLogos } = useQuery({
    queryKey: ["admin-logos-select"],
    queryFn: async () => {
      const resp = await get(LOGO_ENDPOINT);
      if (!resp.status) return [];
      const list = resp.data?.data ?? resp.data;
      return Array.isArray(list) ? list : [];
    },
    staleTime: 60 * 1000,
  });

  const logos = Array.isArray(rawLogos) ? rawLogos : [];

  const allItems = Array.isArray(rawData?.data)
    ? rawData.data
    : Array.isArray(rawData)
      ? rawData
      : [];

  const hasServerPagination = Boolean(rawData?.pagination);
  const totalItems = rawData?.pagination?.total_items ?? allItems.length;
  const totalPages =
    rawData?.pagination?.total_pages ||
    Math.ceil(totalItems / PAGE_SIZE) ||
    1;

  const pageItems =
    !hasServerPagination && allItems.length > PAGE_SIZE
      ? allItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      : allItems;

  // Filter pencarian lokal
  const filtered = pageItems.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const t = item?.title || "";
    const d = item?.description || "";
    return t.toLowerCase().includes(q) || d.toLowerCase().includes(q);
  });

  // 3. Mutasi Simpan (Tambah / Edit)
  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const resp = id
        ? await put(`${ENDPOINT}/${id}`, payload)
        : await post(ENDPOINT, payload);

      if (!resp.status) {
        throw new Error(
          extractError(
            resp,
            id ? "Gagal memperbarui fasilitas." : "Gagal menambahkan fasilitas.",
          ),
        );
      }
      return resp.data;
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.id
          ? "Fasilitas berhasil diperbarui!"
          : "Fasilitas berhasil ditambahkan!",
      );
      if (!variables.id) setPage(1);
      queryClient.invalidateQueries({ queryKey: ["admin-facilities"] });
      closeModal();
    },
    onError: (err) => {
      setFormError(err.message || "Terjadi kesalahan saat menyimpan fasilitas.");
      toast.error(err.message || "Gagal menyimpan fasilitas.");
    },
  });

  // 4. Mutasi Hapus
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await destroy(`${ENDPOINT}/${id}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal menghapus fasilitas."));
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Fasilitas berhasil dihapus.");
      if (pageItems.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      queryClient.invalidateQueries({ queryKey: ["admin-facilities"] });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message || "Gagal menghapus fasilitas.");
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle("");
    setDescription("");
    setLogoId(logos[0]?.id ? String(logos[0].id) : "");
    setSortOrder(totalItems + 1);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setTitle(item?.title || "");
    setDescription(item?.description || "");
    const existingLogoId = item?.logo_id ?? item?.logo?.id ?? "";
    setLogoId(existingLogoId ? String(existingLogoId) : "");
    setSortOrder(item?.sort_order ?? 1);
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setTitle("");
    setDescription("");
    setLogoId("");
    setSortOrder(1);
    setFormError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Judul fasilitas wajib diisi.");
      return;
    }
    if (!description.trim()) {
      setFormError("Deskripsi fasilitas wajib diisi.");
      return;
    }
    if (!logoId) {
      setFormError("Silakan pilih logo fasilitas.");
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      logo_id: Number(logoId),
      sort_order: Number(sortOrder) || 1,
    };

    saveMutation.mutate({ id: editingItem?.id, payload });
  };

  const resolveLogoUrl = (item) => {
    if (item?.logo?.image) return item.logo.image;
    if (typeof item?.logo === "string") return item.logo;
    const found = logos.find(
      (l) => String(l.id) === String(item?.logo_id ?? ""),
    );
    return found?.image || "";
  };

  return (
    <div>
      {/* Header */}
      <header className="va-adm-head">
        <div>
          <h2 className="va-adm-title">Manajemen Fasilitas</h2>
          <p className="va-text">
            Kelola daftar fasilitas villa beserta ikon logo dan urutan tampilnya.{" "}
            {!isLoading && !isError && (
              <span className="va-adm-count">· {totalItems} fasilitas</span>
            )}
          </p>
        </div>

        <button type="button" className="va-btn" onClick={openCreateModal}>
          <Plus size={16} /> Tambah Fasilitas
        </button>
      </header>

      {/* Search Bar */}
      <div style={{ maxWidth: "24rem", marginBottom: "1.5rem" }}>
        <div className="va-field">
          <label className="va-label" htmlFor="fac-search">
            Cari Fasilitas
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="fac-search"
              className="va-input"
              placeholder="Judul atau deskripsi fasilitas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <Search
              size={16}
              style={{
                position: "absolute",
                right: "0.8rem",
                top: "50%",
                transform: "translateY(-50%)",
                opacity: 0.5,
                pointerEvents: "none",
              }}
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>Gagal memuat data: {error?.message}</span>
        </div>
      ) : isLoading ? (
        <div style={{ display: "grid", gap: "0.85rem" }}>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="va-skel" style={{ height: "5rem" }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="va-empty">
          <Layers size={28} strokeWidth={1.5} />
          <strong>Belum ada Fasilitas</strong>
          <p className="va-text">
            Klik tombol "Tambah Fasilitas" untuk menambahkan data baru.
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: "0.85rem" }}>
            {filtered.map((item, idx) => {
              const logoUrl = resolveLogoUrl(item);
              return (
                <div
                  key={item.id ?? idx}
                  style={{
                    background: "var(--paper)",
                    border: "1px solid var(--border, rgba(0,0,0,0.1))",
                    padding: "1rem 1.25rem",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "1rem",
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "1rem",
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    {/* Preview Logo */}
                    <div
                      style={{
                        width: "54px",
                        height: "54px",
                        flexShrink: 0,
                        background: "#ffffff",
                        border: "1px solid var(--line)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "0.4rem",
                      }}
                    >
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={item.title || "Logo fasilitas"}
                          style={{
                            width: "36px",
                            height: "36px",
                            objectFit: "contain",
                            display: "block",
                          }}
                        />
                      ) : (
                        <ImageIcon size={20} style={{ opacity: 0.4 }} />
                      )}
                    </div>

                    {/* Info Fasilitas */}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          marginBottom: "0.2rem",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.75rem",
                            fontFamily: "monospace",
                            color: "var(--muted)",
                          }}
                        >
                          #{item.id ?? (page - 1) * PAGE_SIZE + idx + 1}
                        </span>
                        {item.sort_order !== undefined && (
                          <span
                            style={{
                              fontSize: "0.72rem",
                              padding: "0.1rem 0.45rem",
                              border: "1px solid var(--line)",
                              color: "var(--muted)",
                            }}
                          >
                            Urutan: {item.sort_order}
                          </span>
                        )}
                      </div>
                      <h3
                        style={{
                          fontSize: "1.05rem",
                          fontWeight: 700,
                          color: "var(--fg)",
                        }}
                      >
                        {item.title}
                      </h3>
                      {item.description && (
                        <p
                          className="va-text"
                          style={{
                            fontSize: "0.88rem",
                            marginTop: "0.15rem",
                          }}
                        >
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Aksi */}
                  <div style={{ display: "flex", gap: "0.45rem", flexShrink: 0 }}>
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      onClick={() => openEditModal(item)}
                    >
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      style={{
                        color: "#ef4444",
                        borderColor: "rgba(239, 68, 68, 0.3)",
                      }}
                      onClick={() => setDeleteTarget(item)}
                      title="Hapus Fasilitas"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: "1.5rem",
              display: "flex",
              justifyContent: "flex-end",
            }}
          >
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={(p) => setPage(p)}
            />
          </div>
        </>
      )}

      {/* Modal Tambah / Edit Fasilitas */}
      {modalOpen && (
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
          onClick={closeModal}
        >
          <div
            className="va-paper"
            style={{
              maxWidth: "480px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "1.5rem",
              background: "var(--paper)",
              border: "1px solid var(--fg)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: "0.35rem",
              }}
            >
              <h3 className="va-h3">
                {editingItem ? "Edit Fasilitas" : "Tambah Fasilitas"}
              </h3>
              <button
                type="button"
                className="va-icon-btn"
                onClick={closeModal}
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <p
              className="va-text"
              style={{ marginBottom: "1.25rem", fontSize: "0.9rem" }}
            >
              {editingItem
                ? "Perbarui detail fasilitas, pilihan logo, dan urutan tampilnya."
                : "Isi informasi fasilitas baru yang tersedia di villa."}
            </p>

            {formError && (
              <div
                className="va-alert"
                role="alert"
                style={{ marginBottom: "1rem" }}
              >
                <AlertCircle size={16} />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              style={{ display: "grid", gap: "1rem" }}
            >
              <div className="va-field">
                <label className="va-label" htmlFor="fac-title">
                  Judul Fasilitas *
                </label>
                <input
                  id="fac-title"
                  type="text"
                  className="va-input"
                  placeholder="cth. Private Swimming Pool"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="fac-desc">
                  Deskripsi *
                </label>
                <textarea
                  id="fac-desc"
                  rows={3}
                  className="va-input"
                  placeholder="cth. Kolam renang air hangat dengan pemandangan pegunungan"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="fac-order">
                  Urutan Tampil (Order)
                </label>
                <input
                  id="fac-order"
                  type="number"
                  min="1"
                  className="va-input"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>

              {/* Pemilih Logo Visual */}
              <div className="va-field">
                <span className="va-label">Pilih Logo *</span>
                {logos.length === 0 ? (
                  <p className="va-text" style={{ fontSize: "0.85rem" }}>
                    Belum ada logo tersedia. Tambahkan logo terlebih dahulu di
                    menu Logo.
                  </p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(64px, 1fr))",
                      gap: "0.5rem",
                      maxHeight: "180px",
                      overflowY: "auto",
                      padding: "0.5rem",
                      background: "var(--bg)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {logos.map((logo) => {
                      const isSelected = String(logo.id) === String(logoId);
                      return (
                        <button
                          key={logo.id}
                          type="button"
                          onClick={() => setLogoId(String(logo.id))}
                          title={`Logo #${logo.id}`}
                          style={{
                            height: "58px",
                            background: "#ffffff",
                            border: isSelected
                              ? "2px solid var(--fg)"
                              : "1px solid var(--line)",
                            boxShadow: isSelected
                              ? "0 0 0 2px rgba(0,0,0,0.12)"
                              : "none",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "0.35rem",
                            cursor: "pointer",
                          }}
                        >
                          <img
                            src={logo.image}
                            alt={`Logo #${logo.id}`}
                            style={{
                              width: "36px",
                              height: "36px",
                              objectFit: "contain",
                              display: "block",
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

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
                  disabled={saveMutation.isPending}
                  onClick={closeModal}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="va-btn"
                  disabled={saveMutation.isPending}
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2 size={16} className="va-spin" /> Menyimpan…
                    </>
                  ) : (
                    <>
                      <Save size={16} /> Simpan Perubahan
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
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
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="va-paper"
            style={{
              maxWidth: "400px",
              width: "100%",
              padding: "1.5rem",
              background: "var(--paper)",
              border: "1px solid var(--fg)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="va-h3" style={{ marginBottom: "0.5rem" }}>
              Hapus Fasilitas
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.5rem", fontSize: "0.9rem" }}
            >
              Apakah Anda yakin ingin menghapus fasilitas{" "}
              <strong>{deleteTarget.title}</strong>?
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
              }}
            >
              <button
                type="button"
                className="va-btn va-btn--ghost"
                disabled={deleteMutation.isPending}
                onClick={() => setDeleteTarget(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="va-btn"
                style={{ background: "#ef4444", color: "#fff" }}
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                {deleteMutation.isPending ? (
                  <Loader2 size={16} className="va-spin" />
                ) : (
                  "Ya, Hapus"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}