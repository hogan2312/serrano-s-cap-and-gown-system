import { useEffect, useRef, useState } from "react";

type Props = { onCapture: (file: File) => void; onClose: () => void };

/** Uses the browser's live camera API; permission is requested after the user taps Open camera. */
export function RosterCameraDialog({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Live camera access is unavailable. Open SCAG over HTTPS in your device browser, or use Choose from files / photos.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      } catch (cause) {
        const name = cause instanceof Error ? cause.name : "";
        setError(name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access for this site in your browser or device settings, then try again."
          : name === "NotFoundError"
            ? "No camera was found on this device. Use Choose from files / photos instead."
            : cause instanceof Error ? cause.message : "Unable to open the camera.");
      } finally { if (active) setStarting(false); }
    };
    void start();
    return () => { active = false; streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; };
  }, []);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) { setError("The camera is still starting. Please wait a moment."); return; }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) { setError("Image capture is unavailable in this browser."); return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) { setError("Could not capture the photo. Please try again."); return; }
      onCapture(new File([blob], `roster-${Date.now()}.jpg`, { type: "image/jpeg" }));
    }, "image/jpeg", 0.94);
  };

  return <div className="roster-camera-backdrop" role="dialog" aria-modal="true" aria-label="Capture roster photo">
    <section className="roster-camera-dialog">
      <header><div><h3>Take a roster photo</h3><p>Keep the whole table inside the frame and hold your device steady.</p></div><button type="button" onClick={onClose} aria-label="Close camera">×</button></header>
      <div className="roster-camera-preview">
        <video ref={videoRef} playsInline muted />
        {starting && <span>Starting camera…</span>}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer><button type="button" className="roster-camera-cancel" onClick={onClose}>Cancel</button><button type="button" onClick={capture} disabled={starting || Boolean(error)}>Capture photo</button></footer>
    </section>
  </div>;
}
