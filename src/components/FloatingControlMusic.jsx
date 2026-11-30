import { Play, Pause } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import "../assets/styles/villa.css";

export default function FloatingControlMusic() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src="/music/song.mp3"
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