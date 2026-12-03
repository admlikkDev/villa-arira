import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  Search,
  Save,
  X,
  PackagePlus,
  ListChecks,
} from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useFetch from "../../../hooks/useFetch";
import { formatRupiah } from "../../../hooks/Usevillaquery";
import Pagination from "../../../components/Pagination";
import "../../../assets/styles/villa.css";

const ENDPOINT = "addons";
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

export default function AddonIndex() {
  const { get, post, put, destroy } = useFetch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  // State modal tambah / edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [formError, setFormError] = useState("");

  // State modal konfirmasi hapus
  const [deleteTarget, setDeleteTarget] = useState(null);

  // 1. Fetch daftar Addon
  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-addons", page, PAGE_SIZE],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(PAGE_SIZE),
        sort: "asc",
      });
      const resp = await get(`${ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal memuat daftar addon"));
      }
      return resp.data;
    },
    staleTime: 30 * 1000,
  });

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
    const s = item?.subtitle || "";
    const d = item?.description || "";
    return (
      t.toLowerCase().includes(q) ||
      s.toLowerCase().includes(q) ||
      d.toLowerCase().includes(q)
    );
  });

  // 2. Mutasi Simpan (Tambah / Edit)
  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const resp = id
        ? await put(`${ENDPOINT}/${id}`, payload)
        : await post(ENDPOINT, payload);

      if (!resp.status) {
        throw new Error(
          extractError(
            resp,
            id ? "Gagal memperbarui addon." : "Gagal menambahkan addon.",
          ),
        );
      }
      return resp.data;
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.id
          ? "Addon berhasil diperbarui!"
          : "Addon berhasil ditambahkan!",
      );
      if (!variables.id) setPage(1);
      queryClient.invalidateQueries({ queryKey: ["admin-addons"] });
      closeModal();
    },
    onError: (err) => {
      setFormError(err.message || "Terjadi kesalahan saat menyimpan addon.");
      toast.error(err.message || "Gagal menyimpan addon.");
    },
  });

  // 3. Mutasi Hapus
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await destroy(`${ENDPOINT}/${id}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal menghapus addon."));
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Addon berhasil dihapus.");
      if (pageItems.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      queryClient.invalidateQueries({ queryKey: ["admin-addons"] });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message || "Gagal menghapus addon.");
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle("");
    setSubtitle("");
    setDescription("");
    setPrice("");
    setSortOrder(String(totalItems + 1));
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setTitle(item?.title || "");
    setSubtitle(item?.subtitle || "");
    setDescription(item?.description || "");
    setPrice(item?.price !== undefined && item?.price !== null ? String(item.price) : "");
    setSortOrder(
      item?.sort_order !== undefined && item?.sort_order !== null
        ? String(item.sort_order)
        : "",
    );
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setTitle("");
    setSubtitle("");
    setDescription("");
    setPrice("");
    setSortOrder("");
    setFormError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Judul addon wajib diisi.");
      return;
    }
    if (!price || Number(price) < 0) {
      setFormError("Harga addon wajib diisi dengan angka yang valid.");
      return;
    }

    const payload = {
      title: title.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      price: Number(price),
    };

    if (sortOrder !== "" && Number.isFinite(Number(sortOrder))) {
      payload.sort_order = Number(sortOrder);
    }

    saveMutation.mutate({ id: editingItem?.id, payload });
  };

  return (
    <div>
      {/* Header */}
      <header className="va-adm-head">
        <div>
          <h2 className="va-adm-title">Manajemen Addon</h2>
          <p className="va-text">
            Kelola layanan atau fasilitas tambahan yang dapat dipilih tamu saat
            booking villa.{" "}
            {!isLoading && !isError && (
              <span className="va-adm-count">· {totalItems} addon</span>
            )}
          </p>
        </div>

        <button type="button" className="va-btn" onClick={openCreateModal}>
          <Plus size={16} /> Tambah Addon
        </button>
      </header>

      {/* Search Bar */}
      <div style={{ maxWidth: "24rem", marginBottom: "1.5rem" }}>
        <div className="va-field">
          <label className="va-label" htmlFor="addon-search">
            Cari Addon
          </label>
          <div style={{ position: "relative" }}>
            <input
              id="addon-search"
              className="va-input"
              placeholder="Judul, subjudul, atau deskripsi..."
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
            <div key={i} className="va-skel" style={{ height: "5.5rem" }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="va-empty">
          <PackagePlus size={28} strokeWidth={1.5} />
          <strong>Belum ada Addon</strong>
          <p className="va-text">
            Klik tombol "Tambah Addon" untuk menambahkan layanan tambahan baru.
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: "0.85rem" }}>
            {filtered.map((item, idx) => (
              <div
                key={item.id ?? idx}
                style={{
                  background: "var(--paper)",
                  border: "1px solid var(--border, rgba(0,0,0,0.1))",
                  padding: "1.1rem 1.25rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "1rem",
                  flexWrap: "wrap",
                }}
              >
                {/* Info Utama */}
                <div style={{ minWidth: 0, flex: "1 1 280px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                      marginBottom: "0.25rem",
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
                    {item.subtitle && (
                      <span
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          padding: "0.1rem 0.5rem",
                          background: "var(--bg)",
                          border: "1px solid var(--line)",
                          color: "var(--muted)",
                        }}
                      >
                        {item.subtitle}
                      </span>
                    )}
                    {item.sort_order !== undefined && item.sort_order !== null && (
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
                      fontSize: "1.08rem",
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
                        marginTop: "0.2rem",
                      }}
                    >
                      {item.description}
                    </p>
                  )}
                </div>

                {/* Harga & Aksi */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ textAlign: "right", minWidth: "110px" }}>
                    <span
                      style={{
                        fontSize: "1.05rem",
                        fontWeight: 700,
                        color: "var(--fg)",
                        display: "block",
                      }}
                    >
                      {formatRupiah(item.price ?? 0)}
                    </span>
                    <span style={{ fontSize: "0.72rem", color: "var(--muted)" }}>
                      per item
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    {item.id && (
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        onClick={() => navigate(`/admin/addon/${item.id}`)}
                        title="Kelola Item List Addon"
                      >
                        <ListChecks size={14} /> Detail
                      </button>
                    )}
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      onClick={() => openEditModal(item)}
                      title="Edit Addon"
                    >
                      <Pencil size={14} /> Edit
                    </button>
                    {item.id && (
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        style={{
                          color: "#ef4444",
                          borderColor: "rgba(239, 68, 68, 0.3)",
                        }}
                        onClick={() => setDeleteTarget(item)}
                        title="Hapus Addon"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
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

      {/* Modal Tambah / Edit Addon */}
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
                {editingItem ? "Edit Addon" : "Tambah Addon"}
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
                ? "Perbarui informasi layanan tambahan yang sudah ada."
                : "Isi detail layanan tambahan baru untuk tamu villa."}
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
                <label className="va-label" htmlFor="addon-title">
                  Title *
                </label>
                <input
                  id="addon-title"
                  type="text"
                  className="va-input"
                  placeholder="cth. Extra Bed"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="addon-subtitle">
                  Subtitle
                </label>
                <input
                  id="addon-subtitle"
                  type="text"
                  className="va-input"
                  placeholder="cth. Perlengkapan Tidur Tambahan"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="addon-desc">
                  Description
                </label>
                <textarea
                  id="addon-desc"
                  rows={3}
                  className="va-input"
                  placeholder="Deskripsi singkat mengenai layanan tambahan ini..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "0.85rem",
                }}
              >
                <div className="va-field">
                  <label className="va-label" htmlFor="addon-price">
                    Price (Rp) *
                  </label>
                  <input
                    id="addon-price"
                    type="number"
                    min="0"
                    className="va-input"
                    placeholder="cth. 150000"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>

                <div className="va-field">
                  <label className="va-label" htmlFor="addon-order">
                    Order (opsional)
                  </label>
                  <input
                    id="addon-order"
                    type="number"
                    min="1"
                    className="va-input"
                    placeholder="cth. 1"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                  />
                </div>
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
              Hapus Addon
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.5rem", fontSize: "0.9rem" }}
            >
              Apakah Anda yakin ingin menghapus addon{" "}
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