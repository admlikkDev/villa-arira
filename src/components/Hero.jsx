import { useQuery } from "@tanstack/react-query";
import { ArrowDown, CalendarCheck, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import useFetch from "../hooks/useFetch";
import "../assets/styles/villa.css";

const extractError = (resp, fallback) => {
  if (resp?.message) return resp.message;
  if (typeof resp?.error === "string") return resp.error;
  if (typeof resp?.error?.general === "string") return resp.error.general;
  return fallback;
};

export default function Hero() {
  const { get } = useFetch();

  const fetchData = async () => {
    const resp = await get("/hero-section");
    if (!resp.status) {
      throw new Error(extractError(resp, "Gagal memuat hero section"));
    }
    return resp.data;
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["hero-section"],
    queryFn: fetchData,
  });

  if (isLoading) {
    return (
      <div
        className="va-ink va-state va-state--full"
        style={{ minHeight: "100svh" }}
      >
        <Loader2 className="va-spin" size={28} />
        <p>Memuat Villa Arira…</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="va-ink va-state va-state--full"
        style={{ minHeight: "100svh", padding: "1.5rem", textAlign: "center" }}
      >
        <p>Hero section gagal dimuat: {error.message}</p>
      </div>
    );
  }

  const heroContent = data?.data || data;

  return (
    <section className="va-hero va-hero--mobile-fit va-ink">
      <video
        className="va-hero__video"
        src="/videos/villa-arira-hero-video.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
      />
      <div className="va-hero__shade" />

      <div className="va-hero__body">
        <h1 className="va-hero__title">{heroContent?.title}</h1>
        {heroContent?.subtitle && (
          <p className="va-hero__sub">{heroContent.subtitle}</p>
        )}
        <div className="va-hero__actions">
          <Link className="va-btn va-hero__cta" to="/booking#cek-jadwal">
            <CalendarCheck size={17} />
            <span>Cek harga &amp; ketersediaan</span>
          </Link>
        </div>
      </div>

      <a
        className="va-hero__scroll"
        href="#informasi"
        aria-label="Gulir ke bawah"
      >
        <span>Gulir</span>
        <ArrowDown size={14} />
      </a>
    </section>
  );
}