import { Play, Pause } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import useFetch from "../hooks/useFetch";
import "../assets/styles/villa.css";

export default function FloatingControlMusic() {
  const { pathname } = useLocation();
  const { get } = useFetch();

  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  const { data: appData } = useQuery({
    queryKey: ["application-settings"],
    queryFn: async () => {
      const resp = await get("application");
      if (!resp.status) return null;
      return resp.data?.data ?? resp.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const isWeddingPage =
    pathname === "/wedding" || pathname.startsWith("/wedding/");

  const musicSrc = isWeddingPage
    ? appData?.wedding_music || appData?.music || "/music/song.mp3"
    : appData?.music || "/music/song.mp3";

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !musicSrc) return;

    audio.load();
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [musicSrc]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src={musicSrc}
        loop
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      <div
        className="va-float va-float--right va-float--music"
        style={{
          bottom: "calc(8.25rem + env(safe-area-inset-bottom, 0px))",
          zIndex: 910,
        }}
      >
        <button
          type="button"
          className="va-fab va-fab--square va-fab--responsive"
          onClick={togglePlay}
          title={isPlaying ? "Jeda musik" : "Putar musik"}
          aria-label={isPlaying ? "Jeda musik" : "Putar musik"}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          <span className="va-fab__label">
            {isPlaying ? "Jeda Musik" : "Putar Musik"}
          </span>
        </button>
      </div>
    </>
  );
}