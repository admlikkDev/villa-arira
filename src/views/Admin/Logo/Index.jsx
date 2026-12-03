import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  Image as ImageIcon,
  Save,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import useFetch from "../../../hooks/useFetch";
import Pagination from "../../../components/Pagination";
import "../../../assets/styles/villa.css";

const ENDPOINT = "logos";
const PAGE_SIZE = 10;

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

const flattenImageWithWhiteBg = (file) =>
  new Promise((resolve) => {
    if (!["image/png", "image/webp", "image/gif"].includes(file.type)) {
      resolve(file);
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;

      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f3efe6";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      URL.revokeObjectURL(url);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const newName = file.name.replace(/\.[^.]+$/, ".jpg");
          resolve(new File([blob], newName, { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.95,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });

export default function LogoIndex() {
  const { get, post, put, destroy } = useFetch();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    data: rawData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-logos", page, PAGE_SIZE],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(PAGE_SIZE),
        sort: "desc",
      });
      const resp = await get(`${ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal memuat daftar logo"));
      }
      return resp.data;
    },
    staleTime: 30 * 1000,
  });

  const allLogos = Array.isArray(rawData?.data)
    ? rawData.data
    : Array.isArray(rawData)
      ? rawData
      : [];

  const hasServerPagination = Boolean(rawData?.pagination);
  const totalItems = rawData?.pagination?.total_items ?? allLogos.length;
  const totalPages =
    rawData?.pagination?.total_pages ||
    Math.ceil(totalItems / PAGE_SIZE) ||
    1;

  // Jika backend belum memotong data per halaman, lakukan slice di sisi klien
  const logos =
    !hasServerPagination && allLogos.length > PAGE_SIZE
      ? allLogos.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      : allLogos;

  const saveMutation = useMutation({
    mutationFn: async ({ id, imageFile }) => {
      const processedFile = await flattenImageWithWhiteBg(imageFile);

      const formData = new FormData();
      formData.append("image", processedFile);

      const resp = id
        ? await put(`${ENDPOINT}/${id}`, formData)
        : await post(ENDPOINT, formData);

      if (!resp.status) {
        throw new Error(
          extractError(
            resp,
            id ? "Gagal memperbarui logo." : "Gagal menambahkan logo.",
          ),
        );
      }
      return resp.data;
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.id
          ? "Logo berhasil diperbarui!"
          : "Logo berhasil ditambahkan!",
      );
      if (!variables.id) setPage(1);
      queryClient.invalidateQueries({ queryKey: ["admin-logos"] });
      closeModal();
    },
    onError: (err) => {
      setFormError(err.message || "Terjadi kesalahan saat menyimpan logo.");
      toast.error(err.message || "Gagal menyimpan logo.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await destroy(`${ENDPOINT}/${id}`);
      if (!resp.status) {
        throw new Error(extractError(resp, "Gagal menghapus logo."));
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Logo berhasil dihapus.");
      if (logos.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      queryClient.invalidateQueries({ queryKey: ["admin-logos"] });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message || "Gagal menghapus logo.");
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setFile(null);
    setPreviewUrl("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFile(null);
    setPreviewUrl(item?.image || "");
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setFile(null);
    setPreviewUrl("");
    setFormError("");
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    setFormError("");
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!file) {
      setFormError("Silakan pilih file gambar logo terlebih dahulu.");
      return;
    }
    saveMutation.mutate({ id: editingItem?.id, imageFile: file });
  };

  return (
    <div>
      {/* Header */}
      <header className="va-adm-head">
        <div>
          <h2 className="va-adm-title">Manajemen Logo</h2>
          <p className="va-text">
            Kelola koleksi logo partner atau sertifikasi yang ditampilkan pada
            website.{" "}
            {!isLoading && !isError && (
              <span className="va-adm-count">· {totalItems} logo</span>
            )}
          </p>
        </div>

        <button type="button" className="va-btn" onClick={openCreateModal}>
          <Plus size={16} /> Tambah Logo
        </button>
      </header>

      {/* Content */}
      {isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={16} />
          <span>Gagal memuat data: {error?.message}</span>
        </div>
      ) : isLoading ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: "1rem",
          }}
        >
          {[...Array(4)].map((_, i) => (
            <div key={i} className="va-skel" style={{ height: "12rem" }} />
          ))}
        </div>
      ) : logos.length === 0 ? (
        <div className="va-empty">
          <ImageIcon size={28} strokeWidth={1.5} />
          <strong>Belum ada Logo</strong>
          <p className="va-text">
            Klik tombol "Tambah Logo" untuk mengunggah logo pertama.
          </p>
        </div>
      ) : (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: "1rem",
            }}
          >
            {logos.map((item, idx) => (
              <div
                key={item.id ?? idx}
                style={{
                  background: "var(--paper)",
                  border: "1px solid var(--border, rgba(0,0,0,0.1))",
                  padding: "1rem",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "0.85rem",
                }}
              >
                <div
                  style={{
                    height: "140px",
                    background: "#f3efe6",
                    border: "1px solid var(--line)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "1rem",
                    overflow: "hidden",
                  }}
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={`Logo #${item.id ?? idx + 1}`}
                      style={{
                        width: "84px",
                        height: "84px",
                        objectFit: "contain",
                        display: "block",
                      }}
                    />
                  ) : (
                    <ImageIcon size={24} style={{ opacity: 0.4 }} />
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderTop: "1px solid var(--border, rgba(0,0,0,0.06))",
                    paddingTop: "0.65rem",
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

                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button
                      type="button"
                      className="va-btn va-btn--ghost va-btn--sm"
                      onClick={() => openEditModal(item)}
                      title="Edit Logo"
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
                        title="Hapus Logo"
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

      {/* Modal Tambah / Edit Logo */}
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
              maxWidth: "440px",
              width: "100%",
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
                {editingItem ? "Edit Logo" : "Tambah Logo"}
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
                ? "Unggah gambar baru untuk mengganti logo yang sudah ada."
                : "Pilih file gambar logo yang ingin ditambahkan."}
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
              {previewUrl && (
                <div
                  style={{
                    height: "140px",
                    background: "#f3efe6",
                    border: "1px solid var(--line)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "1rem",
                  }}
                >
                  <img
                    src={previewUrl}
                    alt="Preview Logo"
                    style={{
                      width: "auto",
                      height: "auto",
                      maxWidth: "100%",
                      maxHeight: "100%",
                      objectFit: "contain",
                      display: "block",
                    }}
                  />
                </div>
              )}

              <div className="va-field">
                <label className="va-label" htmlFor="logo-file-input">
                  File Gambar Logo *
                </label>
                <input
                  id="logo-file-input"
                  type="file"
                  accept="image/*"
                  className="va-input"
                  onChange={handleFileChange}
                />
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
              Hapus Logo
            </h3>
            <p
              className="va-text"
              style={{ marginBottom: "1.5rem", fontSize: "0.9rem" }}
            >
              Apakah Anda yakin ingin menghapus logo{" "}
              <strong>#{deleteTarget.id}</strong>?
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