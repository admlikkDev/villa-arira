import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import useFetch from "../../../hooks/useFetch";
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

const GALLERY_TYPE = "wedding";

const ENDPOINTS = {
  photo: "galleries",
  video: "video-galleries",
};

const formatDateTime = (iso) => {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const INITIAL_FORM = {
  title: "",
  description: "",
  sort_order: 1,
  file: null,
};

export default function WeddingGalleryIndex() {
  const { get, post, put, destroy } = useFetch();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("photo");

  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [mediaPreview, setMediaPreview] = useState("");
  const [formErrors, setFormErrors] = useState({});

  const [deleteTarget, setDeleteTarget] = useState(null);

  const isPhoto = activeTab === "photo";
  const currentEndpoint = ENDPOINTS[activeTab];
  const fileFieldName = isPhoto ? "image" : "video";

  // Fetch data foto atau video wedding sesuai tab aktif
  const {
    data: listResult,
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-wedding-media", activeTab, { page, size, search }],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(size),
        type: GALLERY_TYPE,
      });
      if (search.trim()) params.set("search", search.trim());

      const resp = await get(`${currentEndpoint}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal memuat data gallery wedding.",
        );
      }

      const body = resp.data ?? {};
      const rawItems = Array.isArray(body.data) ? body.data : [];
      const items = rawItems.filter(
        (item) => !item.type || item.type === GALLERY_TYPE,
      );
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

  const items = listResult?.items ?? [];
  const pagination = listResult?.pagination ?? {
    page: 1,
    size: 10,
    total_items: 0,
    total_pages: 1,
  };

  const resetFormState = () => {
    setFormOpen(false);
    setEditingItem(null);
    setFormData(INITIAL_FORM);
    setMediaPreview("");
    setFormErrors({});
  };

  const closeFormModal = () => {
    if (saveMutation.isPending) return;
    resetFormState();
  };

  const switchTab = (tab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setPage(1);
    setSearchInput("");
    setSearch("");
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({
      ...INITIAL_FORM,
      sort_order: (pagination.total_items || 0) + 1,
    });
    setMediaPreview("");
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      title: item.title || "",
      description: item.description || "",
      sort_order: item.sort_order ?? 1,
      file: null,
    });
    setMediaPreview(isPhoto ? item.image || "" : item.video || "");
    setFormErrors({});
    setFormOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value, files } = e.target;
    if (files && files[0]) {
      const file = files[0];
      setFormData((prev) => ({ ...prev, file }));
      setMediaPreview(URL.createObjectURL(file));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Mutasi Create & Update (otomatis type: "wedding")
  const saveMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append("title", formData.title.trim());
      fd.append("description", formData.description.trim());
      fd.append("sort_order", String(Number(formData.sort_order) || 1));
      fd.append("type", GALLERY_TYPE);

      if (formData.file instanceof File) {
        fd.append(fileFieldName, formData.file);
      }

      const resp = editingItem
        ? await put(`${currentEndpoint}/${editingItem.id}`, fd)
        : await post(currentEndpoint, fd);

      if (!resp.status) throw resp.error;
      return resp.data;
    },
    onSuccess: () => {
      const label = isPhoto ? "Foto" : "Video";
      toast.success(
        editingItem
          ? `${label} gallery wedding berhasil diperbarui!`
          : `${label} gallery wedding berhasil ditambahkan!`,
      );
      queryClient.invalidateQueries({
        queryKey: ["admin-wedding-media", activeTab],
      });
      // Tutup modal langsung tanpa terblokir pengecekan isPending
      resetFormState();
    },
    onError: (err) => {
      if (typeof err === "object" && err !== null) {
        setFormErrors(err.message ? { general: err.message, ...err } : err);
      } else {
        setFormErrors({ general: String(err) });
      }
      toast.error(err?.message || "Gagal menyimpan data gallery wedding.");
    },
  });

  // Mutasi Delete menggunakan destroy()
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await destroy(`${currentEndpoint}/${id}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal menghapus item gallery.",
        );
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success(
        `${isPhoto ? "Foto" : "Video"} gallery wedding berhasil dihapus!`,
      );
      queryClient.invalidateQueries({
        queryKey: ["admin-wedding-media", activeTab],
      });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!formData.title.trim()) nextErrors.title = "Judul wajib diisi.";
    if (!editingItem && !(formData.file instanceof File)) {
      nextErrors.file = isPhoto
        ? "File gambar wajib diunggah."
        : "File video wajib diunggah.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }
    setFormErrors({});
    saveMutation.mutate();
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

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
          <h2 className="va-adm-title">Gallery Wedding</h2>
          <p className="va-text">
            Kelola foto dan video dokumentasi khusus halaman Wedding dalam satu
            tempat.
          </p>
        </div>

        <button
          type="button"
          className="va-btn"
          style={{ borderRadius: 0 }}
          onClick={openCreateModal}
        >
          <Plus size={16} />{" "}
          {isPhoto ? "Tambah Foto Wedding" : "Tambah Video Wedding"}
        </button>
      </header>

      {/* Tab Switcher Foto / Video */}
      <div
        className="va-tabs"
        role="tablist"
        aria-label="Kategori media wedding"
        style={{ marginBottom: "1.25rem" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isPhoto}
          className="va-tab"
          onClick={() => switchTab("photo")}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}
        >
          <ImageIcon size={15} /> Foto Wedding
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isPhoto}
          className="va-tab"
          onClick={() => switchTab("video")}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}
        >
          <Film size={15} /> Video Wedding
        </button>
      </div>

      {/* Bar Pencarian */}
      <div
        className="va-paper"
        style={{
          padding: "1rem 1.15rem",
          marginBottom: "1.25rem",
          border: "1px solid rgba(0,0,0,0.09)",
          borderRadius: 0,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.75rem",
        }}
      >
        <form
          onSubmit={handleSearchSubmit}
          style={{
            display: "flex",
            gap: "0.5rem",
            flex: "1 1 280px",
            maxWidth: "420px",
          }}
        >
          <input
            type="text"
            className="va-input"
            placeholder={
              isPhoto
                ? "Cari judul foto wedding…"
                : "Cari judul video wedding…"
            }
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
          {search && (
            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              style={{ borderRadius: 0, flexShrink: 0 }}
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setPage(1);
              }}
            >
              Reset
            </button>
          )}
        </form>

        <span className="va-muted" style={{ fontSize: "0.84rem" }}>
          Total {isPhoto ? "foto" : "video"}:{" "}
          <strong>{pagination.total_items}</strong>
        </span>
      </div>

      {/* Konten Tabel */}
      {isLoading ? (
        <div className="va-state" style={{ minHeight: "40vh" }}>
          <Loader2 className="va-spin" size={28} />
          <p>Memuat {isPhoto ? "foto" : "video"} gallery wedding…</p>
        </div>
      ) : isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error?.message || "Gagal memuat gallery wedding."}</span>
        </div>
      ) : items.length === 0 ? (
        <div
          className="va-empty va-paper"
          style={{
            padding: "3rem 1.5rem",
            border: "1px solid rgba(0,0,0,0.09)",
            borderRadius: 0,
          }}
        >
          <strong>
            Belum ada {isPhoto ? "foto" : "video"} gallery wedding
          </strong>
          <p className="va-text">
            Klik tombol &ldquo;
            {isPhoto ? "Tambah Foto Wedding" : "Tambah Video Wedding"}&rdquo;
            untuk mengunggah media pertama.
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
                <th style={{ padding: "0.85rem 1rem", width: "70px" }}>
                  Urutan
                </th>
                <th style={{ padding: "0.85rem 1rem", width: "220px" }}>
                  {isPhoto ? "Preview Foto" : "Preview Video"}
                </th>
                <th style={{ padding: "0.85rem 1rem" }}>
                  Judul &amp; Deskripsi
                </th>
                <th style={{ padding: "0.85rem 1rem" }}>Diperbarui</th>
                <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const mediaUrl = isPhoto ? item.image : item.video;

                return (
                  <tr
                    key={item.id}
                    style={{ borderBottom: "1px solid rgba(0,0,0,0.07)" }}
                  >
                    <td style={{ padding: "0.85rem 1rem", fontWeight: 700 }}>
                      #{item.sort_order ?? "-"}
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      {mediaUrl ? (
                        <div
                          style={{
                            width: "190px",
                            height: "112px",
                            background: "#111",
                            border: "1px solid rgba(0,0,0,0.15)",
                            overflow: "hidden",
                          }}
                        >
                          {isPhoto ? (
                            <img
                              src={mediaUrl}
                              alt={item.title}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                              }}
                            />
                          ) : (
                            <video
                              src={mediaUrl}
                              controls
                              preload="metadata"
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                              }}
                            />
                          )}
                        </div>
                      ) : (
                        <span className="va-muted">Tidak ada media</span>
                      )}
                    </td>

                    <td style={{ padding: "0.85rem 1rem", maxWidth: "360px" }}>
                      <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>
                        {item.title}
                      </div>
                      <p
                        className="va-muted"
                        style={{
                          margin: "0.25rem 0 0",
                          fontSize: "0.82rem",
                          whiteSpace: "pre-line",
                        }}
                      >
                        {item.description || "-"}
                      </p>
                    </td>

                    <td style={{ padding: "0.85rem 1rem", fontSize: "0.8rem" }}>
                      <div>{formatDateTime(item.updated_at)}</div>
                      <small className="va-muted">ID #{item.id}</small>
                    </td>

                    <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          gap: "0.45rem",
                          flexWrap: "wrap",
                          justifyContent: "flex-end",
                        }}
                      >
                        <button
                          type="button"
                          className="va-btn va-btn--ghost va-btn--sm"
                          style={{ borderRadius: 0 }}
                          onClick={() => openEditModal(item)}
                        >
                          <Edit3 size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          className="va-btn va-btn--ghost va-btn--sm"
                          style={{ borderRadius: 0, color: "#b91c1c" }}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 size={14} /> Hapus
                        </button>
                      </div>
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

      {/* Modal Tambah / Edit Foto atau Video Wedding */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => !open && closeFormModal()}
      >
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "620px",
            width: "95vw",
            maxHeight: "90vh",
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
            }}
          >
            <DialogTitle style={{ margin: 0 }}>
              {editingItem
                ? `Edit ${isPhoto ? "Foto" : "Video"} Gallery Wedding`
                : `Tambah ${isPhoto ? "Foto" : "Video"} Gallery Wedding`}
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.25rem" }}>
              Media akan otomatis tersimpan dengan kategori{" "}
              <strong>wedding</strong>.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "1.5rem",
                display: "grid",
                gap: "1.15rem",
              }}
            >
              {formErrors.general && (
                <div
                  className="va-alert"
                  role="alert"
                  style={{ borderRadius: 0 }}
                >
                  <AlertCircle size={16} />
                  <span>{formErrors.general}</span>
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 130px",
                  gap: "1rem",
                }}
              >
                <div className="va-field">
                  <label className="va-label" htmlFor="wg-title">
                    Judul {isPhoto ? "Foto" : "Video"}
                  </label>
                  <input
                    id="wg-title"
                    name="title"
                    type="text"
                    className="va-input"
                    placeholder={
                      isPhoto
                        ? "cth. Dekorasi Pelaminan Outdoor"
                        : "cth. Highlight Intimate Wedding"
                    }
                    value={formData.title}
                    onChange={handleInputChange}
                    disabled={saveMutation.isPending}
                    style={{ borderRadius: 0 }}
                  />
                  {formErrors.title && (
                    <p className="va-error">{formErrors.title}</p>
                  )}
                </div>

                <div className="va-field">
                  <label className="va-label" htmlFor="wg-sort">
                    Urutan
                  </label>
                  <input
                    id="wg-sort"
                    name="sort_order"
                    type="number"
                    min="1"
                    className="va-input"
                    value={formData.sort_order}
                    onChange={handleInputChange}
                    disabled={saveMutation.isPending}
                    style={{ borderRadius: 0 }}
                  />
                  {formErrors.sort_order && (
                    <p className="va-error">{formErrors.sort_order}</p>
                  )}
                </div>
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="wg-desc">
                  Deskripsi
                </label>
                <textarea
                  id="wg-desc"
                  name="description"
                  rows="3"
                  className="va-input"
                  placeholder="Deskripsi singkat momen atau konsep wedding…"
                  value={formData.description}
                  onChange={handleInputChange}
                  disabled={saveMutation.isPending}
                  style={{ borderRadius: 0 }}
                />
                {formErrors.description && (
                  <p className="va-error">{formErrors.description}</p>
                )}
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="wg-file">
                  {isPhoto
                    ? "File Gambar (JPG, PNG, WebP)"
                    : "File Video (MP4, WebM)"}{" "}
                  {editingItem ? "(Opsional jika tidak diganti)" : ""}
                </label>
                <input
                  id="wg-file"
                  name={fileFieldName}
                  type="file"
                  accept={
                    isPhoto
                      ? "image/jpeg,image/jpg,image/png,image/webp"
                      : "video/mp4,video/webm,video/*"
                  }
                  className="va-input"
                  onChange={handleInputChange}
                  disabled={saveMutation.isPending}
                  style={{ borderRadius: 0 }}
                />
                {(formErrors.file ||
                  formErrors.image ||
                  formErrors.video) && (
                  <p className="va-error">
                    {formErrors.file || formErrors.image || formErrors.video}
                  </p>
                )}

                {mediaPreview && (
                  <div
                    style={{
                      marginTop: "0.75rem",
                      border: "1px solid rgba(0,0,0,0.12)",
                      background: "#000",
                    }}
                  >
                    {isPhoto ? (
                      <img
                        src={mediaPreview}
                        alt="Preview Foto Wedding"
                        style={{
                          width: "100%",
                          maxHeight: "250px",
                          objectFit: "contain",
                          display: "block",
                        }}
                      />
                    ) : (
                      <video
                        src={mediaPreview}
                        controls
                        style={{
                          width: "100%",
                          maxHeight: "250px",
                          display: "block",
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>

            <DialogFooter
              style={{
                padding: "1rem 1.5rem",
                borderTop: "1px solid rgba(0,0,0,0.09)",
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
              }}
            >
              <button
                type="button"
                className="va-btn va-btn--ghost"
                style={{ borderRadius: 0 }}
                disabled={saveMutation.isPending}
                onClick={closeFormModal}
              >
                Batal
              </button>
              <button
                type="submit"
                className="va-btn"
                style={{ borderRadius: 0 }}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 size={15} className="va-spin" /> Mengunggah…
                  </>
                ) : (
                  <>
                    <Upload size={15} />{" "}
                    {editingItem
                      ? "Simpan Perubahan"
                      : `Simpan ${isPhoto ? "Foto" : "Video"}`}
                  </>
                )}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Konfirmasi Hapus */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) =>
          !open && !deleteMutation.isPending && setDeleteTarget(null)
        }
      >
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "440px",
            width: "92vw",
            borderRadius: 0,
            zIndex: 9999,
          }}
        >
          <DialogHeader>
            <DialogTitle
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              {isPhoto ? <ImageIcon size={18} /> : <Film size={18} />} Hapus{" "}
              {isPhoto ? "Foto" : "Video"} Wedding?
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.4rem" }}>
              {isPhoto ? "Foto" : "Video"}{" "}
              <strong>{deleteTarget?.title}</strong> akan dihapus permanen dari
              gallery wedding. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter
            style={{
              marginTop: "1rem",
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.5rem",
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost"
              style={{ borderRadius: 0 }}
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </button>
            <button
              type="button"
              className="va-btn"
              style={{
                borderRadius: 0,
                background: "#b91c1c",
                borderColor: "#b91c1c",
              }}
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 size={15} className="va-spin" /> Menghapus…
                </>
              ) : (
                <>
                  <Trash2 size={15} /> Ya, Hapus
                </>
              )}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}