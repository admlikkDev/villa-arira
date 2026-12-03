import { useState } from "react";
import { useSearchParams } from "react-router-dom";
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
  ListChecks,
} from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useFetch from "../../../hooks/useFetch";
import Pagination from "../../../components/Pagination";
import "../../../assets/styles/villa.css";

const SPEC_ENDPOINT = "specifications";
const GALLERY_ENDPOINT = "specification-gallery";
const LOGO_ENDPOINT = "logos?unpage=true";
const PAGE_SIZE = 8;

const TABS = [
  { key: "spesifikasi", label: "Spesifikasi" },
  { key: "gambar", label: "Gambar spesifikasi" },
];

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

/* ============================================================================
 * TAB 1: SPESIFIKASI (CRUD + Logo Selector + Pagination)
 * ========================================================================== */
function SpecificationTab() {
  const { get, post, put, destroy } = useFetch();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Tambah / Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [text, setText] = useState("");
  const [logoId, setLogoId] = useState("");
  const [sortOrder, setSortOrder] = useState(1);
  const [formError, setFormError] = useState("");

  // Modal Hapus
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-specifications", page, PAGE_SIZE],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(PAGE_SIZE),
        sort: "asc",
      });
      const resp = await get(`${SPEC_ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal memuat daftar spesifikasi"));
      }
      return resp.data;
    },
    staleTime: 30 * 1000,
  });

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

  const filtered = pageItems.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return String(item?.text || "").toLowerCase().includes(q);
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const resp = id
        ? await put(`${SPEC_ENDPOINT}/${id}`, payload)
        : await post(SPEC_ENDPOINT, payload);

      if (!resp.status) {
        throw new Error(
          extractError(
            resp,
            id
              ? "Gagal memperbarui spesifikasi."
              : "Gagal menambahkan spesifikasi.",
          ),
        );
      }
      return resp.data;
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.id
          ? "Spesifikasi berhasil diperbarui!"
          : "Spesifikasi berhasil ditambahkan!",
      );
      if (!variables.id) setPage(1);
      queryClient.invalidateQueries({ queryKey: ["admin-specifications"] });
      closeModal();
    },
    onError: (err) => {
      setFormError(err.message || "Terjadi kesalahan saat menyimpan data.");
      toast.error(err.message || "Gagal menyimpan spesifikasi.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await destroy(`${SPEC_ENDPOINT}/${id}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal menghapus spesifikasi."));
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Spesifikasi berhasil dihapus.");
      if (pageItems.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      queryClient.invalidateQueries({ queryKey: ["admin-specifications"] });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message || "Gagal menghapus spesifikasi.");
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setText("");
    setLogoId(logos[0]?.id ? String(logos[0].id) : "");
    setSortOrder(totalItems + 1);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setText(item?.text || "");
    const existingLogoId = item?.logo_id ?? item?.logo?.id ?? "";
    setLogoId(existingLogoId ? String(existingLogoId) : "");
    setSortOrder(item?.sort_order ?? 1);
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setText("");
    setLogoId("");
    setSortOrder(1);
    setFormError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) {
      setFormError("Teks spesifikasi wajib diisi.");
      return;
    }
    if (!logoId) {
      setFormError("Silakan pilih logo spesifikasi.");
      return;
    }

    const payload = {
      text: text.trim(),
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
      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "1.5rem",
        }}
      >
        <div className="va-field" style={{ flex: "1 1 260px", maxWidth: "24rem" }}>
          <label className="va-label" htmlFor="spec-search">
            Cari Spesifikasi
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="spec-search"
              className="va-input"
              placeholder="Cari teks spesifikasi..."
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

        <button type="button" className="va-btn" onClick={openCreateModal}>
          <Plus size={16} /> Tambah Spesifikasi
        </button>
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
            <div key={i} className="va-skel" style={{ height: "4.75rem" }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="va-empty">
          <ListChecks size={28} strokeWidth={1.5} />
          <strong>Belum ada Spesifikasi</strong>
          <p className="va-text">
            Klik tombol "Tambah Spesifikasi" untuk menambahkan data baru.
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
                    padding: "0.95rem 1.25rem",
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
                    <div
                      style={{
                        width: "52px",
                        height: "52px",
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
                          alt={item.text || "Logo spesifikasi"}
                          style={{
                            width: "34px",
                            height: "34px",
                            objectFit: "contain",
                            display: "block",
                          }}
                        />
                      ) : (
                        <ImageIcon size={20} style={{ opacity: 0.4 }} />
                      )}
                    </div>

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
                          fontSize: "1.02rem",
                          fontWeight: 700,
                          color: "var(--fg)",
                        }}
                      >
                        {item.text}
                      </h3>
                    </div>
                  </div>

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
                      title="Hapus Spesifikasi"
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

      {/* Modal Tambah / Edit Spesifikasi */}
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
                {editingItem ? "Edit Spesifikasi" : "Tambah Spesifikasi"}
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
                ? "Perbarui teks spesifikasi, logo, dan urutan tampilnya."
                : "Isi poin spesifikasi baru yang akan ditampilkan."}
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
                <label className="va-label" htmlFor="spec-text">
                  Teks Spesifikasi *
                </label>
                <input
                  id="spec-text"
                  type="text"
                  className="va-input"
                  placeholder="cth. 4 Kamar Tidur King Size"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="spec-order">
                  Urutan Tampil (Order)
                </label>
                <input
                  id="spec-order"
                  type="number"
                  min="1"
                  className="va-input"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>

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
              Hapus Spesifikasi
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.5rem", fontSize: "0.9rem" }}
            >
              Apakah Anda yakin ingin menghapus spesifikasi{" "}
              <strong>{deleteTarget.text}</strong>?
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

/* ============================================================================
 * TAB 2: GAMBAR SPESIFIKASI (image1, image2, image3 + Edit + Pagination)
 * ========================================================================== */
function SpecificationGalleryTab() {
  const { get, put } = useFetch();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);

  // Modal Edit Gambar Spesifikasi
  const [editingItem, setEditingItem] = useState(null);
  const [files, setFiles] = useState({
    image1: null,
    image2: null,
    image3: null,
  });
  const [previews, setPreviews] = useState({
    image1: "",
    image2: "",
    image3: "",
  });
  const [formError, setFormError] = useState("");

  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-specification-gallery", page, 6],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: "6",
      });
      const resp = await get(`${GALLERY_ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal memuat gambar spesifikasi"));
      }
      return resp.data;
    },
    staleTime: 30 * 1000,
  });

  // Antisipasi response berupa array atau single object
  const rawList = Array.isArray(rawData?.data)
    ? rawData.data
    : Array.isArray(rawData)
      ? rawData
      : rawData?.data && typeof rawData.data === "object"
        ? [rawData.data]
        : rawData && typeof rawData === "object" && !Array.isArray(rawData)
          ? [rawData]
          : [];

  const hasServerPagination = Boolean(rawData?.pagination);
  const totalItems = rawData?.pagination?.total_items ?? rawList.length;
  const totalPages =
    rawData?.pagination?.total_pages || Math.ceil(totalItems / 6) || 1;

  const items =
    !hasServerPagination && rawList.length > 6
      ? rawList.slice((page - 1) * 6, page * 6)
      : rawList;

  const updateMutation = useMutation({
    mutationFn: async ({ id, selectedFiles }) => {
      const formData = new FormData();
      if (selectedFiles.image1) formData.append("image1", selectedFiles.image1);
      if (selectedFiles.image2) formData.append("image2", selectedFiles.image2);
      if (selectedFiles.image3) formData.append("image3", selectedFiles.image3);

      const endpoint = id
        ? `${GALLERY_ENDPOINT}/${id}`
        : GALLERY_ENDPOINT;
      const resp = await put(endpoint, formData);

      if (!resp.status) {
        throw new Error(
          extractError(resp, "Gagal memperbarui gambar spesifikasi."),
        );
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Gambar spesifikasi berhasil diperbarui!");
      queryClient.invalidateQueries({
        queryKey: ["admin-specification-gallery"],
      });
      closeEditModal();
    },
    onError: (err) => {
      setFormError(err.message || "Terjadi kesalahan saat mengunggah gambar.");
      toast.error(err.message || "Gagal memperbarui gambar.");
    },
  });

  const openEditModal = (item) => {
    setEditingItem(item);
    setFiles({ image1: null, image2: null, image3: null });
    setPreviews({
      image1: item?.image1 || "",
      image2: item?.image2 || "",
      image3: item?.image3 || "",
    });
    setFormError("");
  };

  const closeEditModal = () => {
    setEditingItem(null);
    setFiles({ image1: null, image2: null, image3: null });
    setPreviews({ image1: "", image2: "", image3: "" });
    setFormError("");
  };

  const handleFileChange = (key, e) => {
    const selected = e.target.files?.[0];
    setFormError("");
    if (!selected) return;
    setFiles((prev) => ({ ...prev, [key]: selected }));
    setPreviews((prev) => ({ ...prev, [key]: URL.createObjectURL(selected) }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!files.image1 && !files.image2 && !files.image3) {
      setFormError("Pilih minimal satu gambar baru untuk diperbarui.");
      return;
    }
    updateMutation.mutate({ id: editingItem?.id, selectedFiles: files });
  };

  return (
    <div>
      {isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>Gagal memuat data: {error?.message}</span>
        </div>
      ) : isLoading ? (
        <div style={{ display: "grid", gap: "1rem" }}>
          {[...Array(2)].map((_, i) => (
            <div key={i} className="va-skel" style={{ height: "14rem" }} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="va-empty">
          <ImageIcon size={28} strokeWidth={1.5} />
          <strong>Belum ada Gambar Spesifikasi</strong>
          <p className="va-text">Data galeri gambar spesifikasi belum tersedia.</p>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: "1.25rem" }}>
            {items.map((item, idx) => (
              <div
                key={item.id ?? idx}
                style={{
                  background: "var(--paper)",
                  border: "1px solid var(--border, rgba(0,0,0,0.1))",
                  padding: "1.25rem",
                  display: "grid",
                  gap: "1rem",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "0.75rem",
                  }}
                >
                  <div>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontFamily: "monospace",
                        color: "var(--muted)",
                      }}
                    >
                      Galeri Spesifikasi #{item.id ?? idx + 1}
                    </span>
                    <h3
                      style={{
                        fontSize: "1.05rem",
                        fontWeight: 700,
                        color: "var(--fg)",
                      }}
                    >
                      Koleksi 3 Gambar Spesifikasi
                    </h3>
                  </div>

                  <button
                    type="button"
                    className="va-btn va-btn--sm"
                    onClick={() => openEditModal(item)}
                  >
                    <Pencil size={14} /> Edit Gambar
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "1rem",
                  }}
                >
                  {[
                    { key: "image1", label: "Gambar 1", src: item.image1 },
                    { key: "image2", label: "Gambar 2", src: item.image2 },
                    { key: "image3", label: "Gambar 3", src: item.image3 },
                  ].map((imgSlot) => (
                    <div
                      key={imgSlot.key}
                      style={{
                        border: "1px solid var(--line)",
                        background: "var(--bg)",
                        padding: "0.65rem",
                        display: "grid",
                        gap: "0.5rem",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          color: "var(--muted)",
                        }}
                      >
                        {imgSlot.label}
                      </span>
                      <div
                        style={{
                          height: "180px",
                          background: "#ffffff",
                          border: "1px solid var(--line)",
                          overflow: "hidden",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {imgSlot.src ? (
                          <img
                            src={imgSlot.src}
                            alt={imgSlot.label}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                        ) : (
                          <ImageIcon size={24} style={{ opacity: 0.35 }} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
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

      {/* Modal Edit 3 Gambar */}
      {editingItem && (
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
          onClick={closeEditModal}
        >
          <div
            className="va-paper"
            style={{
              maxWidth: "560px",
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
              <h3 className="va-h3">Edit Gambar Spesifikasi</h3>
              <button
                type="button"
                className="va-icon-btn"
                onClick={closeEditModal}
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <p
              className="va-text"
              style={{ marginBottom: "1.25rem", fontSize: "0.9rem" }}
            >
              Unggah gambar baru pada slot yang ingin diganti. Slot yang tidak
              diisi akan tetap menggunakan gambar lama.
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
              {[
                { key: "image1", label: "Image 1" },
                { key: "image2", label: "Image 2" },
                { key: "image3", label: "Image 3" },
              ].map((slot) => (
                <div
                  key={slot.key}
                  className="va-field"
                  style={{
                    padding: "0.85rem",
                    background: "var(--bg)",
                    border: "1px solid var(--line)",
                  }}
                >
                  <label className="va-label" htmlFor={`spec-gal-${slot.key}`}>
                    {slot.label}
                  </label>

                  {previews[slot.key] && (
                    <div
                      style={{
                        height: "120px",
                        marginBottom: "0.5rem",
                        background: "#ffffff",
                        border: "1px solid var(--line)",
                        overflow: "hidden",
                      }}
                    >
                      <img
                        src={previews[slot.key]}
                        alt={`Preview ${slot.label}`}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    </div>
                  )}

                  <input
                    id={`spec-gal-${slot.key}`}
                    type="file"
                    accept="image/*"
                    className="va-input"
                    onChange={(e) => handleFileChange(slot.key, e)}
                  />
                </div>
              ))}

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
                  disabled={updateMutation.isPending}
                  onClick={closeEditModal}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="va-btn"
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending ? (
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
    </div>
  );
}

/* ============================================================================
 * HALAMAN UTAMA SPECIFICATION INDEX
 * ========================================================================== */
export default function SpecificationIndex() {
  const [params, setParams] = useSearchParams();
  const active = params.get("tab") === "gambar" ? "gambar" : "spesifikasi";

  const selectTab = (key) =>
    setParams(key === "spesifikasi" ? {} : { tab: key }, { replace: true });

  return (
    <div>
      {/* Header */}
      <header className="va-adm-head">
        <div>
          <h2 className="va-adm-title">
            {active === "gambar"
              ? "Manajemen Gambar Spesifikasi"
              : "Manajemen Spesifikasi"}
          </h2>
          <p className="va-text">
            {active === "gambar"
              ? "Kelola 3 foto utama yang tampil pada bagian spesifikasi villa."
              : "Kelola daftar poin spesifikasi villa beserta logo dan urutannya."}
          </p>
        </div>
      </header>

      {/* Tabs */}
      <div
        className="va-tabs"
        role="tablist"
        aria-label="Bagian spesifikasi"
        style={{ marginBottom: "1.5rem" }}
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active === t.key}
            className="va-tab"
            onClick={() => selectTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      {active === "gambar" ? (
        <SpecificationGalleryTab />
      ) : (
        <SpecificationTab />
      )}
    </div>
  );
}