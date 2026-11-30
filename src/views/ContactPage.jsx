import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  MessageCircle,
  MapPin,
  ArrowUpRight,
  Loader2,
} from "lucide-react";
import "../assets/styles/villa.css";
import useFetch from "../hooks/useFetch";
import { toast } from "sonner";

const FALLBACK_WA = "6281234567890";
const ADDRESS =
  "Jl. Mekartani No.59, Kertawangi, Kec. Cisarua, Kab. Bandung Barat 40551";
const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Villa Arira " + ADDRESS)}`;

// Ubah awalan 08... menjadi 628... khusus untuk link wa.me
const formatWaLinkNumber = (rawPhone) => {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return FALLBACK_WA;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
};

export default function ContactPage() {
  const [error, setError] = useState({
    firstname: "",
    lastname: "",
    email: "",
    message: "",
  });

  const { get, post } = useFetch();
  const [loading, setLoading] = useState(false);

  // Ambil phone_number admin dari endpoint /application
  const { data: appSetting } = useQuery({
    queryKey: ["application-setting"],
    queryFn: async () => {
      const resp = await get("application");
      if (!resp.status) return null;
      const raw = resp.data?.data ?? resp.data;
      return Array.isArray(raw) ? raw[0] : raw;
    },
    staleTime: 5 * 60 * 1000,
  });

  const adminPhone = String(appSetting?.phone_number || "").trim();
  const waLinkNumber = formatWaLinkNumber(adminPhone);
  const villaName = appSetting?.title || "Villa Arira";

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);

    const formEl = e.target;
    const formData = Object.fromEntries(new FormData(formEl));

    // 1. Simpan ke endpoint messages
    const resp = await post("messages", formData);
    if (!resp.status) {
      setLoading(false);
      setError(resp.error || {});
      toast.error("Gagal mengirim pesan.");
      return;
    }

    // 2. Kirim notifikasi ke WhatsApp admin via /whatsapp/send-text
    const fullName = [formData.firstname, formData.lastname]
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join(" ");

    const waText = [
      `*Pesan Baru dari Website ${villaName}*`,
      ``,
      `Nama: ${fullName || "-"}`,
      `Email: ${String(formData.email || "-").trim()}`,
      `Pesan:`,
      `${String(formData.message || "").trim()}`,
    ].join("\n");

    if (adminPhone) {
      await post("whatsapp/send-text", {
        phone: adminPhone,
        message: waText,
      });
    }

    setError({
      firstname: "",
      lastname: "",
      email: "",
      message: "",
    });
    formEl.reset();
    toast.success("Pesan berhasil dikirim ke admin.");
    setLoading(false);
  };

  return (
    <>
      {/* Hero */}
      <header className="va-ink va-page-hero">
        <div className="va-wrap va-page-hero__inner">
          <div>
            <span className="va-eyebrow">Hubungi kami</span>
            <h1 className="va-page-hero__title">
              Pusat bantuan &amp; reservasi
            </h1>
          </div>
          <p className="va-lead">
            Punya pertanyaan seputar ketersediaan kamar, paket gathering, atau
            detail fasilitas {villaName}? Tim kami siap membantu.
          </p>
        </div>
      </header>

      {/* Form + info */}
      <section className="va-paper va-section">
        <div className="va-wrap va-contact">
          {/* Kiri: formulir */}
          <form className="va-contact__form" onSubmit={submit} noValidate>
            <div>
              <h2
                className="va-h2"
                style={{
                  fontSize: "clamp(2rem, 3.5vw, 2.8rem)",
                  marginBottom: "0.6rem",
                }}
              >
                Kirim pesan ke admin
              </h2>
              <p className="va-text">
                Tanyakan jadwal kosong atau konsultasikan acara spesial Anda.
                Pesan akan diteruskan langsung ke WhatsApp admin.
              </p>
            </div>

            <div className="va-contact__row">
              <div className="va-field">
                <label className="va-label" htmlFor="firstname">
                  Nama depan
                </label>
                <input
                  id="firstname"
                  name="firstname"
                  type="text"
                  autoComplete="given-name"
                  placeholder="cth. Budi"
                  className="va-input"
                  aria-invalid={Boolean(error?.firstname)}
                />
                {error?.firstname && (
                  <p className="va-error">{error.firstname}</p>
                )}
              </div>
              <div className="va-field">
                <label className="va-label" htmlFor="lastname">
                  Nama belakang
                </label>
                <input
                  id="lastname"
                  name="lastname"
                  type="text"
                  autoComplete="family-name"
                  placeholder="cth. Santoso"
                  className="va-input"
                  aria-invalid={Boolean(error?.lastname)}
                />
                {error?.lastname && (
                  <p className="va-error">{error.lastname}</p>
                )}
              </div>
            </div>

            <div className="va-field">
              <label className="va-label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="budi@gmail.com"
                className="va-input"
                aria-invalid={Boolean(error?.email)}
              />
              {error?.email && <p className="va-error">{error.email}</p>}
            </div>

            <div className="va-field">
              <label className="va-label" htmlFor="message">
                Pesan / detail kebutuhan
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                className="va-input"
                placeholder="Tuliskan tanggal rencana sewa atau pertanyaan Anda di sini..."
                aria-invalid={Boolean(error?.message)}
              />
              {error?.message && <p className="va-error">{error.message}</p>}
            </div>

            <button
              type="submit"
              className="va-btn va-btn--block"
              style={{ padding: "1.05rem" }}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="va-spin" size={28} strokeWidth={1.5} />
              ) : (
                "Kirim pesan sekarang"
              )}
            </button>
          </form>

          {/* Kanan: info */}
          <div className="va-contact__side">
            <div className="va-cells va-cells--1">
              <div className="va-cell">
                <MessageCircle size={24} strokeWidth={1.5} />
                <h3 className="va-h3">Respon cepat via WhatsApp</h3>
                <p className="va-text">
                  Butuh cek tanggal kosong dan kalkulasi harga rombongan?
                  Hubungi admin operasional kami langsung.
                </p>
                <a
                  className="va-btn va-btn--ghost va-cell__push"
                  style={{ alignSelf: "flex-start" }}
                  href={`https://wa.me/${waLinkNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Tanya villa <ArrowUpRight size={16} />
                </a>
              </div>

              <div className="va-cell">
                <MapPin size={24} strokeWidth={1.5} />
                <h3 className="va-h3">Panduan lokasi &amp; alamat</h3>
                <p className="va-text">
                  {ADDRESS}. Akses jalan mudah dijangkau kendaraan roda empat
                  dan bus pariwisata ukuran sedang.
                </p>
                <a
                  className="va-link va-cell__push"
                  style={{ alignSelf: "flex-start" }}
                  href={MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Lihat petunjuk Google Maps <ArrowUpRight size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}