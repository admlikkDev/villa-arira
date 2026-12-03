import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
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

const VIDEO_TYPE = "booking";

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

const formatFileSize = (bytes) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const INITIAL_FORM = {
  title: "",
  description: "",
  sort_order: 1,
  file: null,
};

const isVideoProcessing = (item) => {
  if (!item) return false;
  const st = String(item.status || "").toLowerCase();
  if (st === "ready") return false;
  if (st === "failed" || st === "error") return false;
  return Boolean(st) || !item.video;
};

export default function GalleryIndex() {
  const { get, post, put, destroy, delete: del } = useFetch();
  const deleteRequest = destroy || del;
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

  // State progress bar upload & kompresi
  // phase: 'idle' | 'uploading' | 'compressing' | 'done'
  const [uploadPhase, setUploadPhase] = useState("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [processingVideoId, setProcessingVideoId] = useState(null);
  const progressTimerRef = useRef(null);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const isPhoto = activeTab === "photo";
  const currentEndpoint = ENDPOINTS[activeTab];
  const fileFieldName = isPhoto ? "image" : "video";

  // 1. Query utama untuk tabel
  const {
    data: listResult,
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-booking-media", activeTab, { page, size, search }],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(size),
      });
      if (!isPhoto) {
        params.set("type", VIDEO_TYPE);
      }
      if (search.trim()) params.set("search", search.trim());

      const resp = await get(`${currentEndpoint}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal memuat data galeri.",
        );
      }

      const body = resp.data ?? {};
      const rawItems = Array.isArray(body.data) ? body.data : [];
      const items = isPhoto
        ? rawItems.filter(
            (item) => String(item.type || "").toLowerCase() !== "wedding",
          )
        : rawItems.filter(
            (item) =>
              !item.type || String(item.type).toLowerCase() === VIDEO_TYPE,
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

  // 2. Query khusus polling status kompresi memakai unpage=true & type=booking
  const hasAnyProcessingInTable =
    activeTab === "video" && items.some(isVideoProcessing);

  const { data: unpagedVideos = [] } = useQuery({
    queryKey: ["admin-booking-videos-processing"],
    enabled:
      activeTab === "video" &&
      (Boolean(processingVideoId) || hasAnyProcessingInTable),
    queryFn: async () => {
      const params = new URLSearchParams({
        type: VIDEO_TYPE,
        unpage: "true",
      });
      const resp = await get(`video-galleries?${params.toString()}`);
      if (!resp.status) return [];
      const body = resp.data ?? {};
      return Array.isArray(body.data)
        ? body.data
        : Array.isArray(body)
          ? body
          : [];
    },
    refetchInterval: 3000,
  });

  // 3. Sinkronkan status dari hasil unpage=true ke modal & tabel utama
  useEffect(() => {
    if (activeTab !== "video" || unpagedVideos.length === 0) return;

    const statusChanged = items.some((row) => {
      const fresh = unpagedVideos.find((v) => Number(v.id) === Number(row.id));
      return fresh && fresh.status !== row.status;
    });
    if (statusChanged) {
      queryClient.invalidateQueries({
        queryKey: ["admin-booking-media", "video"],
      });
    }

    if (!processingVideoId) return;
    const target = unpagedVideos.find(
      (it) => Number(it.id) === Number(processingVideoId),
    );
    if (!target) return;

    const st = String(target.status || "").toLowerCase();
    if (st === "ready") {
      setUploadPhase("done");
      setUploadPercent(100);
      toast.success("Video selesai dikompres dan siap ditayangkan!");
      queryClient.invalidateQueries({
        queryKey: ["admin-booking-media", "video"],
      });
      const t = setTimeout(() => {
        setProcessingVideoId(null);
        resetFormState();
      }, 900);
      return () => clearTimeout(t);
    }

    if (st === "failed" || st === "error") {
      setProcessingVideoId(null);
      setUploadPhase("idle");
      setFormErrors({
        general: "Proses kompresi video gagal di server. Silakan coba lagi.",
      });
      toast.error("Kompresi video gagal.");
    }
  }, [activeTab, unpagedVideos, items, processingVideoId, queryClient]);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, []);

  const stopSimulatedProgress = () => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  const startSimulatedProgress = () => {
    stopSimulatedProgress();
    setUploadPhase("uploading");
    setUploadPercent(8);

    progressTimerRef.current = setInterval(() => {
      setUploadPercent((prev) => {
        if (prev < 65) return prev + 7;
        if (prev < 88) return prev + 2;
        return prev;
      });
    }, 350);
  };

  const resetFormState = () => {
    stopSimulatedProgress();
    setFormOpen(false);
    setEditingItem(null);
    setFormData(INITIAL_FORM);
    setMediaPreview("");
    setFormErrors({});
    setUploadPhase("idle");
    setUploadPercent(0);
    setProcessingVideoId(null);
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
    setUploadPhase("idle");
    setUploadPercent(0);
    setProcessingVideoId(null);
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
    setUploadPhase("idle");
    setUploadPercent(0);
    setProcessingVideoId(null);
    setFormOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value, files } = e.target;
    if (files && files[0]) {
      const file = files[0];
      setFormErrors((prev) => ({ ...prev, file: undefined }));
      setFormData((prev) => ({ ...prev, file }));
      setMediaPreview(URL.createObjectURL(file));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Mutasi Create & Update (video memakai type: "booking")
  const saveMutation = useMutation({
    mutationFn: async () => {
      const hasNewVideoFile = !isPhoto && formData.file instanceof File;
      if (hasNewVideoFile) {
        startSimulatedProgress();
      }

      const fd = new FormData();
      fd.append("title", formData.title.trim());
      fd.append("description", formData.description.trim());
      fd.append("sort_order", String(Number(formData.sort_order) || 1));

      if (!isPhoto) {
        fd.append("type", VIDEO_TYPE);
      }

      if (formData.file instanceof File) {
        fd.append(fileFieldName, formData.file);
      }

      const resp = editingItem
        ? await put(`${currentEndpoint}/${editingItem.id}`, fd)
        : await post(currentEndpoint, fd);

      if (!resp.status) throw resp.error;
      return resp.data;
    },
    onSuccess: (respData) => {
      stopSimulatedProgress();
      const savedItem = respData?.data ?? respData;
      const label = isPhoto ? "Foto" : "Video";

      queryClient.invalidateQueries({
        queryKey: ["admin-booking-media", activeTab],
      });

      // Jika upload video baru dan statusnya belum 'ready' (sedang dikompres server)
      if (
        !isPhoto &&
        formData.file instanceof File &&
        savedItem?.id &&
        String(savedItem.status || "").toLowerCase() !== "ready"
      ) {
        setUploadPhase("compressing");
        setUploadPercent(95);
        setProcessingVideoId(savedItem.id);
        toast.info("Video berhasil diunggah. Server sedang mengompres video…");
        return;
      }

      if (!isPhoto && formData.file instanceof File) {
        setUploadPhase("done");
        setUploadPercent(100);
      }

      toast.success(
        editingItem
          ? `${label} galeri berhasil diperbarui!`
          : `${label} galeri berhasil ditambahkan!`,
      );
      resetFormState();
    },
    onError: (err) => {
      stopSimulatedProgress();
      setUploadPhase("idle");
      setUploadPercent(0);
      if (typeof err === "object" && err !== null) {
        setFormErrors(err.message ? { general: err.message, ...err } : err);
      } else {
        setFormErrors({ general: String(err) });
      }
      toast.error(err?.message || "Gagal menyimpan data galeri.");
    },
  });

  // Mutasi Delete
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await deleteRequest(`${currentEndpoint}/${id}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal menghapus item galeri.",
        );
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success(`${isPhoto ? "Foto" : "Video"} galeri berhasil dihapus!`);
      queryClient.invalidateQueries({
        queryKey: ["admin-booking-media", activeTab],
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

  const isBusyUploading =
    saveMutation.isPending || uploadPhase === "compressing";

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
          <h2 className="va-adm-title">Manajemen Galeri</h2>
          <p className="va-text">
            Kelola koleksi foto dan video dokumentasi galeri website dalam satu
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
          {isPhoto ? "Tambah Foto Galeri" : "Tambah Video Galeri"}
        </button>
      </header>

      {/* Tab Switcher Foto / Video */}
      <div
        className="va-tabs"
        role="tablist"
        aria-label="Kategori media galeri"
        style={{ marginBottom: "1.25rem" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isPhoto}
          className="va-tab"
          onClick={() => switchTab("photo")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.45rem",
          }}
        >
          <ImageIcon size={15} /> Foto Galeri
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isPhoto}
          className="va-tab"
          onClick={() => switchTab("video")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.45rem",
          }}
        >
          <Film size={15} /> Video Galeri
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
              isPhoto ? "Cari judul foto galeri…" : "Cari judul video galeri…"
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
          <p>Memuat {isPhoto ? "foto" : "video"} galeri…</p>
        </div>
      ) : isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error?.message || "Gagal memuat data galeri."}</span>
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
          <strong>Belum ada {isPhoto ? "foto" : "video"} galeri</strong>
          <p className="va-text">
            Klik tombol &ldquo;
            {isPhoto ? "Tambah Foto Galeri" : "Tambah Video Galeri"}&rdquo;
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
                {!isPhoto && (
                  <th style={{ padding: "0.85rem 1rem", width: "160px" }}>
                    Status
                  </th>
                )}
                <th style={{ padding: "0.85rem 1rem" }}>Diperbarui</th>
                <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const mediaUrl = isPhoto ? item.image : item.video;
                const processing = !isPhoto && isVideoProcessing(item);
                const statusLower = String(item.status || "").toLowerCase();

                return (
                  <tr
                    key={item.id}
                    style={{ borderBottom: "1px solid rgba(0,0,0,0.07)" }}
                  >
                    <td style={{ padding: "0.85rem 1rem", fontWeight: 700 }}>
                      #{item.sort_order ?? "-"}
                    </td>

                    <td style={{ padding: "0.85rem 1rem" }}>
                      {processing ? (
                        <div
                          style={{
                            width: "190px",
                            height: "112px",
                            background: "var(--bg)",
                            border: "1px dashed rgba(0,0,0,0.25)",
                            display: "grid",
                            placeItems: "center",
                            padding: "0.75rem",
                            textAlign: "center",
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gap: "0.35rem",
                              placeItems: "center",
                            }}
                          >
                            <Loader2 size={20} className="va-spin" />
                            <span
                              style={{ fontSize: "0.74rem", fontWeight: 600 }}
                            >
                              Mengompres video…
                            </span>
                          </div>
                        </div>
                      ) : mediaUrl ? (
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

                    {!isPhoto && (
                      <td style={{ padding: "0.85rem 1rem" }}>
                        {statusLower === "ready" ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.3rem",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              padding: "0.18rem 0.55rem",
                              background: "rgba(16, 185, 129, 0.12)",
                              color: "#059669",
                            }}
                          >
                            <CheckCircle2 size={13} /> Ready
                          </span>
                        ) : statusLower === "failed" ||
                          statusLower === "error" ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.3rem",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              padding: "0.18rem 0.55rem",
                              background: "rgba(239, 68, 68, 0.12)",
                              color: "#dc2626",
                            }}
                          >
                            Failed
                          </span>
                        ) : (
                          <div style={{ display: "grid", gap: "0.35rem" }}>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.35rem",
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                color: "#d97706",
                              }}
                            >
                              <Loader2 size={13} className="va-spin" />{" "}
                              {item.status || "Processing"}
                            </span>
                            <div
                              style={{
                                width: "100%",
                                height: "4px",
                                background: "rgba(0,0,0,0.08)",
                                overflow: "hidden",
                              }}
                            >
                              <div
                                style={{
                                  width: "70%",
                                  height: "100%",
                                  background: "#d97706",
                                  transition: "width 0.4s ease",
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                    )}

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

      {/* Modal Tambah / Edit Foto atau Video Galeri */}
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
                ? `Edit ${isPhoto ? "Foto" : "Video"} Galeri`
                : `Tambah ${isPhoto ? "Foto" : "Video"} Galeri`}
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.25rem" }}>
              {isPhoto ? (
                "Unggah foto baru beserta judul, urutan, dan deskripsinya."
              ) : (
                <>
                  Video akan otomatis tersimpan dengan kategori{" "}
                  <strong>booking</strong>.
                </>
              )}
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

              {/* Progress Bar Upload & Kompresi Video */}
              {!isPhoto && uploadPhase !== "idle" && (
                <div
                  style={{
                    padding: "1rem",
                    background: "var(--bg)",
                    border: "1px solid var(--fg)",
                    display: "grid",
                    gap: "0.55rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.5rem",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.45rem",
                      }}
                    >
                      {uploadPhase === "done" ? (
                        <CheckCircle2 size={16} style={{ color: "#059669" }} />
                      ) : (
                        <Loader2 size={16} className="va-spin" />
                      )}
                      {uploadPhase === "uploading" &&
                        "1/2 Mengunggah file video ke server…"}
                      {uploadPhase === "compressing" &&
                        "2/2 Server sedang mengompres video…"}
                      {uploadPhase === "done" &&
                        "Selesai! Video berhasil dikompres."}
                    </span>
                    <span style={{ fontFamily: "monospace" }}>
                      {uploadPercent}%
                    </span>
                  </div>

                  {/* Bar Track */}
                  <div
                    style={{
                      width: "100%",
                      height: "8px",
                      background: "rgba(0,0,0,0.1)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${uploadPercent}%`,
                        height: "100%",
                        background:
                          uploadPhase === "done" ? "#059669" : "var(--fg)",
                        transition: "width 0.35s ease",
                      }}
                    />
                  </div>

                  <p
                    className="va-muted"
                    style={{ fontSize: "0.78rem", margin: 0 }}
                  >
                    {uploadPhase === "uploading"
                      ? "Mohon tunggu, jangan tutup halaman saat file sedang diunggah."
                      : uploadPhase === "compressing"
                        ? "Kompresi video berjalan di server. Anda bisa menunggu di sini atau menutup jendela ini — status di tabel akan otomatis berubah menjadi Ready."
                        : "Video sudah siap ditampilkan di halaman booking."}
                  </p>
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
                  <label className="va-label" htmlFor="gal-title">
                    Judul {isPhoto ? "Foto" : "Video"}
                  </label>
                  <input
                    id="gal-title"
                    name="title"
                    type="text"
                    className="va-input"
                    placeholder={
                      isPhoto
                        ? "cth. Suasana Ruang Tamu"
                        : "cth. Villa Tour Utama"
                    }
                    value={formData.title}
                    onChange={handleInputChange}
                    disabled={isBusyUploading}
                    style={{ borderRadius: 0 }}
                  />
                  {formErrors.title && (
                    <p className="va-error">{formErrors.title}</p>
                  )}
                </div>

                <div className="va-field">
                  <label className="va-label" htmlFor="gal-sort">
                    Urutan
                  </label>
                  <input
                    id="gal-sort"
                    name="sort_order"
                    type="number"
                    min="1"
                    className="va-input"
                    value={formData.sort_order}
                    onChange={handleInputChange}
                    disabled={isBusyUploading}
                    style={{ borderRadius: 0 }}
                  />
                  {formErrors.sort_order && (
                    <p className="va-error">{formErrors.sort_order}</p>
                  )}
                </div>
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="gal-desc">
                  Deskripsi
                </label>
                <textarea
                  id="gal-desc"
                  name="description"
                  rows="3"
                  className="va-input"
                  placeholder="Tuliskan keterangan singkat mengenai media ini…"
                  value={formData.description}
                  onChange={handleInputChange}
                  disabled={isBusyUploading}
                  style={{ borderRadius: 0 }}
                />
                {formErrors.description && (
                  <p className="va-error">{formErrors.description}</p>
                )}
              </div>

              <div className="va-field">
                <label className="va-label" htmlFor="gal-file">
                  {isPhoto
                    ? "File Gambar (JPG, PNG, WebP)"
                    : "File Video (MP4, WebM)"}{" "}
                  {editingItem ? "(Opsional jika tidak diganti)" : ""}
                </label>
                <input
                  id="gal-file"
                  name={fileFieldName}
                  type="file"
                  accept={
                    isPhoto
                      ? "image/jpeg,image/jpg,image/png,image/webp"
                      : "video/mp4,video/webm,video/*"
                  }
                  className="va-input"
                  onChange={handleInputChange}
                  disabled={isBusyUploading}
                  style={{ borderRadius: 0 }}
                />
                {formData.file instanceof File && (
                  <p
                    className="va-muted"
                    style={{ fontSize: "0.78rem", marginTop: "0.3rem" }}
                  >
                    File dipilih: <strong>{formData.file.name}</strong> (
                    {formatFileSize(formData.file.size)})
                  </p>
                )}
                {(formErrors.file ||
                  formErrors.image ||
                  formErrors.video ||
                  formErrors.type) && (
                  <p className="va-error">
                    {formErrors.file ||
                      formErrors.image ||
                      formErrors.video ||
                      formErrors.type}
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
                        alt="Preview Foto Galeri"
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
                {uploadPhase === "compressing"
                  ? "Tutup & Proses di Latar"
                  : "Batal"}
              </button>
              <button
                type="submit"
                className="va-btn"
                style={{ borderRadius: 0 }}
                disabled={isBusyUploading}
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 size={15} className="va-spin" /> Mengunggah…
                  </>
                ) : uploadPhase === "compressing" ? (
                  <>
                    <Loader2 size={15} className="va-spin" /> Mengompres…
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
              {isPhoto ? "Foto" : "Video"} Galeri?
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.4rem" }}>
              {isPhoto ? "Foto" : "Video"}{" "}
              <strong>{deleteTarget?.title}</strong> akan dihapus permanen dari
              galeri. Tindakan ini tidak dapat dibatalkan.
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