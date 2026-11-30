import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  Loader2,
  Mail,
  Search,
  Trash2,
  User,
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

const ENDPOINT = "messages";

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

const BOX_STYLE = {
  padding: "1rem 1.15rem",
  borderRadius: 0,
  background: "rgba(0, 0, 0, 0.025)",
  border: "1px solid rgba(0, 0, 0, 0.09)",
};

export default function MessageIndex() {
  const { get, remove } = useFetch();
  const queryClient = useQueryClient();

  // State paginasi & pencarian
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("desc");

  // State modal detail & hapus
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    data: listResult,
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-messages", { page, size, sort, search }],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        size: String(size),
        sort,
      });
      if (search.trim()) params.set("search", search.trim());

      const resp = await get(`${ENDPOINT}?${params.toString()}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal memuat pesan masuk.",
        );
      }

      const body = resp.data ?? {};
      const items = Array.isArray(body.data) ? body.data : [];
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

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const resp = await remove(`${ENDPOINT}/${id}`);
      if (!resp.status) {
        throw new Error(
          typeof resp.error === "string"
            ? resp.error
            : resp.error?.message || "Gagal menghapus pesan.",
        );
      }
      return resp.data;
    },
    onSuccess: () => {
      toast.success("Pesan berhasil dihapus!");
      queryClient.invalidateQueries({ queryKey: ["admin-messages"] });
      if (selectedMessage?.id === deleteTarget?.id) {
        setSelectedMessage(null);
      }
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const messages = listResult?.items ?? [];
  const pagination = listResult?.pagination ?? {
    page: 1,
    size: 10,
    total_items: 0,
    total_pages: 1,
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  const fullNameOf = (item) =>
    [item?.firstname, item?.lastname].filter(Boolean).join(" ") || "-";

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
          <h2 className="va-adm-title">Messages</h2>
          <p className="va-text">
            Kelola pesan masuk dan pertanyaan dari pengunjung website.
          </p>
        </div>

        <span className="va-muted" style={{ fontSize: "0.85rem" }}>
          Total pesan: <strong>{pagination.total_items}</strong>
        </span>
      </header>

      {/* Bar Pencarian & Urutan */}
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
            maxWidth: "460px",
          }}
        >
          <input
            type="text"
            className="va-input"
            placeholder="Cari nama, email, atau isi pesan…"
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

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span className="va-muted" style={{ fontSize: "0.82rem" }}>
            Urutan:
          </span>
          <select
            className="va-input"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            style={{
              width: "auto",
              padding: "0.35rem 0.65rem",
              borderRadius: 0,
              fontSize: "0.82rem",
            }}
          >
            <option value="desc">Terbaru</option>
            <option value="asc">Terlama</option>
          </select>
        </div>
      </div>

      {/* Tabel Pesan */}
      {isLoading ? (
        <div className="va-state" style={{ minHeight: "40vh" }}>
          <Loader2 className="va-spin" size={28} />
          <p>Memuat pesan masuk…</p>
        </div>
      ) : isError ? (
        <div className="va-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error?.message || "Gagal memuat pesan masuk."}</span>
        </div>
      ) : messages.length === 0 ? (
        <div
          className="va-empty va-paper"
          style={{
            padding: "3rem 1.5rem",
            border: "1px solid rgba(0,0,0,0.09)",
            borderRadius: 0,
          }}
        >
          <strong>Belum ada pesan masuk</strong>
          <p className="va-text">
            Pesan yang dikirim pengunjung melalui halaman Contact akan tampil di
            sini.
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
                <th style={{ padding: "0.85rem 1rem" }}>Pengirim</th>
                <th style={{ padding: "0.85rem 1rem" }}>Email</th>
                <th style={{ padding: "0.85rem 1rem" }}>Pesan</th>
                <th style={{ padding: "0.85rem 1rem", width: "165px" }}>
                  Waktu Masuk
                </th>
                <th
                  style={{
                    padding: "0.85rem 1rem",
                    textAlign: "right",
                    width: "170px",
                  }}
                >
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {messages.map((item) => (
                <tr
                  key={item.id}
                  style={{ borderBottom: "1px solid rgba(0,0,0,0.07)" }}
                >
                  <td style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>
                    <div>{fullNameOf(item)}</div>
                    <small className="va-muted" style={{ fontSize: "0.74rem" }}>
                      ID #{item.id}
                    </small>
                  </td>

                  <td style={{ padding: "0.85rem 1rem" }}>
                    {item.email ? (
                      <a href={`mailto:${item.email}`} className="va-link">
                        {item.email}
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>

                  <td style={{ padding: "0.85rem 1rem", maxWidth: "380px" }}>
                    <p
                      style={{
                        margin: 0,
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        lineHeight: 1.45,
                      }}
                    >
                      {item.message || "-"}
                    </p>
                  </td>

                  <td style={{ padding: "0.85rem 1rem", fontSize: "0.8rem" }}>
                    {formatDateTime(item.created_at)}
                  </td>

                  <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                    <div
                      style={{
                        display: "inline-flex",
                        gap: "0.45rem",
                        justifyContent: "flex-end",
                      }}
                    >
                      <button
                        type="button"
                        className="va-btn va-btn--ghost va-btn--sm"
                        style={{ borderRadius: 0 }}
                        onClick={() => setSelectedMessage(item)}
                      >
                        <Eye size={14} /> Detail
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
              ))}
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
                dari {pagination.total_items} pesan (Halaman {pagination.page}{" "}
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

      {/* Modal Detail Pesan */}
      <Dialog
        open={Boolean(selectedMessage)}
        onOpenChange={(open) => !open && setSelectedMessage(null)}
      >
        <DialogContent
          className="va-paper va-modal"
          style={{
            maxWidth: "580px",
            width: "94vw",
            maxHeight: "88vh",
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
              Detail Pesan #{selectedMessage?.id}
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.25rem" }}>
              Diterima pada {formatDateTime(selectedMessage?.created_at)}
            </DialogDescription>
          </DialogHeader>

          {selectedMessage && (
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "1.5rem",
                display: "grid",
                gap: "1.15rem",
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    marginBottom: "0.5rem",
                  }}
                >
                  <User size={14} className="va-muted" />
                  <span
                    className="va-label"
                    style={{
                      margin: 0,
                      fontSize: "0.74rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    Informasi Pengirim
                  </span>
                </div>

                <dl
                  style={{
                    ...BOX_STYLE,
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "0.85rem 1.25rem",
                    margin: 0,
                  }}
                >
                  <div>
                    <dt
                      className="va-muted"
                      style={{
                        fontSize: "0.72rem",
                        textTransform: "uppercase",
                      }}
                    >
                      Nama Depan
                    </dt>
                    <dd style={{ margin: "0.2rem 0 0", fontWeight: 600 }}>
                      {selectedMessage.firstname || "-"}
                    </dd>
                  </div>

                  <div>
                    <dt
                      className="va-muted"
                      style={{
                        fontSize: "0.72rem",
                        textTransform: "uppercase",
                      }}
                    >
                      Nama Belakang
                    </dt>
                    <dd style={{ margin: "0.2rem 0 0", fontWeight: 600 }}>
                      {selectedMessage.lastname || "-"}
                    </dd>
                  </div>

                  <div style={{ gridColumn: "1 / -1" }}>
                    <dt
                      className="va-muted"
                      style={{
                        fontSize: "0.72rem",
                        textTransform: "uppercase",
                      }}
                    >
                      Email
                    </dt>
                    <dd style={{ margin: "0.2rem 0 0", fontWeight: 600 }}>
                      {selectedMessage.email || "-"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    marginBottom: "0.5rem",
                  }}
                >
                  <Inbox size={14} className="va-muted" />
                  <span
                    className="va-label"
                    style={{
                      margin: 0,
                      fontSize: "0.74rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    Isi Pesan
                  </span>
                </div>

                <div style={BOX_STYLE}>
                  <p
                    className="va-text"
                    style={{
                      margin: 0,
                      whiteSpace: "pre-line",
                      lineHeight: 1.6,
                    }}
                  >
                    {selectedMessage.message || "-"}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter
            style={{
              padding: "1rem 1.5rem",
              borderTop: "1px solid rgba(0,0,0,0.09)",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <button
              type="button"
              className="va-btn va-btn--ghost va-btn--sm"
              style={{ borderRadius: 0, color: "#b91c1c" }}
              onClick={() => setDeleteTarget(selectedMessage)}
            >
              <Trash2 size={14} /> Hapus Pesan
            </button>

            <div style={{ display: "flex", gap: "0.5rem" }}>
              {selectedMessage?.email && (
                <a
                  href={`mailto:${selectedMessage.email}?subject=${encodeURIComponent(
                    `Balasan Pertanyaan - Villa Arira`,
                  )}`}
                  className="va-btn va-btn--sm"
                  style={{ borderRadius: 0 }}
                >
                  <Mail size={14} /> Balas via Email
                </a>
              )}
              <button
                type="button"
                className="va-btn va-btn--ghost va-btn--sm"
                style={{ borderRadius: 0 }}
                onClick={() => setSelectedMessage(null)}
              >
                Tutup
              </button>
            </div>
          </DialogFooter>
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
            maxWidth: "430px",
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
              <Trash2 size={17} /> Hapus Pesan Masuk?
            </DialogTitle>
            <DialogDescription style={{ marginTop: "0.4rem" }}>
              Pesan dari <strong>{fullNameOf(deleteTarget)}</strong> akan
              dihapus permanen. Tindakan ini tidak dapat dibatalkan.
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